use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::sync::mpsc::channel;
use std::time::Duration;

use serde_json::json;
use tempfile::TempDir;

use super::*;
use crate::error::{AppError, Result};

fn remove(path: &Path) -> Result<()> {
    fs::remove_file(path).map_err(|error| AppError::TrashFailed(error.to_string()))
}

fn refuse(_: &Path) -> Result<()> {
    Err(AppError::TrashFailed("거절".into()))
}

fn id(value: &str) -> Id {
    Id::new(value).unwrap()
}

fn text(id: &str, name: &str) -> String {
    format!("{{\n  \"formatVersion\": 1,\n  \"id\": \"{id}\",\n  \"name\": \"{name}\"\n}}\n")
}

fn page(id_: &str) -> SpecRef {
    SpecRef::Page {
        project_id: id("p1"),
        id: id(id_),
    }
}

fn component(project: Option<&str>, id_: &str) -> SpecRef {
    SpecRef::Component {
        project_id: project.map(id),
        id: id(id_),
    }
}

/// 프로젝트 `p1`(admin), `p2`(customer)와 페이지 `a`가 있는 워크스페이스.
struct Fixture {
    folder: TempDir,
    store: SpecStore,
}

impl Fixture {
    fn new() -> Self {
        let folder = TempDir::new().unwrap();
        let fixture = Self {
            folder,
            store: SpecStore::new(remove),
        };
        fixture.write("workspace.samwise", &text("w1", "회사 명세"));
        fixture.write("projects/admin/project.json", &text("p1", "관리자"));
        fixture.write("projects/customer/project.json", &text("p2", "고객"));
        fixture.write("projects/admin/pages/a.json", &text("a", "목록"));
        fixture.open();
        fixture
    }

    fn path(&self, relative: &str) -> PathBuf {
        self.folder.path().join(relative)
    }

    fn write(&self, relative: &str, contents: &str) {
        let path = self.path(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, contents).unwrap();
    }

    fn read(&self, relative: &str) -> String {
        fs::read_to_string(self.path(relative)).unwrap()
    }

    fn open(&self) -> Scan {
        self.store.open(self.folder.path()).unwrap().1
    }

    fn hash(&self, relative: &str) -> String {
        hash_of(self.read(relative).as_bytes())
    }

    fn save(&self, spec_ref: &SpecRef, contents: &str, expected: Option<&str>) -> Result<Saved> {
        self.store.locked()?.save(spec_ref, contents, expected)
    }

    fn temporary_files(&self, relative: &str) -> usize {
        fs::read_dir(self.path(relative))
            .unwrap()
            .filter(|entry| {
                let name = entry.as_ref().unwrap().file_name();
                name.to_string_lossy().ends_with(".tmp")
            })
            .count()
    }
}

fn reasons(scan: &Scan) -> Vec<(&str, ProblemReason)> {
    scan.problems
        .iter()
        .map(|problem| (problem.path.as_str(), problem.reason))
        .collect()
}

fn opened(scan: &Scan) -> Vec<SpecRef> {
    scan.files
        .iter()
        .map(|file| file.spec_ref.clone())
        .collect()
}

#[test]
fn saves_new_and_read_files_and_keeps_text_as_is() {
    let fixture = Fixture::new();
    let contents = "{\"id\":\"b\",   \"formatVersion\":1,\"extra\":[1,2]}";

    let saved = fixture.save(&page("b"), contents, None).unwrap();

    assert_eq!(fixture.read("projects/admin/pages/b.json"), contents);
    let read = fixture.store.locked().unwrap().read(&page("b")).unwrap();
    assert_eq!((read.text.as_str(), read.hash), (contents, saved.hash));
}

#[test]
fn creates_a_kind_folder_that_git_left_out() {
    let fixture = Fixture::new();

    fixture
        .save(&component(None, "c"), &text("c", "버튼"), None)
        .unwrap();

    assert!(fixture.path("components/c.json").is_file());
}

#[test]
fn refuses_to_save_over_outside_changes() {
    let fixture = Fixture::new();
    let read_hash = fixture.hash("projects/admin/pages/a.json");
    let outside = text("a", "밖에서");
    fixture.write("projects/admin/pages/a.json", &outside);

    let error = fixture
        .save(&page("a"), &text("a", "안에서"), Some(&read_hash))
        .unwrap_err();

    let AppError::FileChanged { hash, .. } = error else {
        panic!("{error}");
    };
    assert_eq!(fixture.read("projects/admin/pages/a.json"), outside);
    assert_eq!(fixture.temporary_files("projects/admin/pages"), 0);
    // 오류에 담긴 해시로 다시 저장하면 덮어쓴다.
    fixture
        .save(&page("a"), &text("a", "안에서"), Some(&hash))
        .unwrap();
    assert_eq!(
        fixture.read("projects/admin/pages/a.json"),
        text("a", "안에서")
    );
}

#[test]
fn saves_over_a_broken_outside_file_with_the_reported_hash() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/pages/a.json", "<<<<<<< HEAD");

    let Err(AppError::FileChanged { hash, .. }) =
        fixture.save(&page("a"), &text("a", "내 것"), Some("old"))
    else {
        panic!("바뀐 파일을 알려야 한다");
    };
    let read = fixture.store.locked().unwrap().read(&page("a"));
    assert!(matches!(read, Err(AppError::FileInvalid { hash: on_read, .. }) if on_read == hash));
    fixture
        .save(&page("a"), &text("a", "내 것"), Some(&hash))
        .unwrap();

    assert_eq!(
        fixture.read("projects/admin/pages/a.json"),
        text("a", "내 것")
    );
}

#[test]
fn refuses_missing_and_already_existing_files() {
    let fixture = Fixture::new();

    let missing = fixture.save(&page("b"), &text("b", "x"), Some("hash"));
    let exists = fixture.save(&page("a"), &text("a", "x"), None);

    assert!(matches!(missing, Err(AppError::FileMissing(_))));
    assert!(matches!(exists, Err(AppError::FileExists(_))));
    assert!(!fixture.path("projects/admin/pages/b.json").exists());
    assert_eq!(
        fixture.read("projects/admin/pages/a.json"),
        text("a", "목록")
    );
    assert_eq!(fixture.temporary_files("projects/admin/pages"), 0);

    // git은 마지막 파일을 지우면 폴더도 지운다.
    fs::remove_dir_all(fixture.path("projects/admin/pages")).unwrap();
    let gone = fixture.save(&page("a"), &text("a", "x"), Some("hash"));
    assert!(matches!(gone, Err(AppError::FileMissing(_))));
    assert!(!fixture.path("projects/admin/pages").exists());
}

#[test]
fn late_save_does_not_bring_back_a_trashed_file() {
    let fixture = Fixture::new();
    let hash = fixture.hash("projects/admin/pages/a.json");
    fixture
        .store
        .locked()
        .unwrap()
        .trash_spec(&page("a"), &hash)
        .unwrap();

    let late = fixture.save(&page("a"), &text("a", "늦은 저장"), Some(&hash));

    assert!(matches!(late, Err(AppError::FileMissing(_))));
    assert!(!fixture.path("projects/admin/pages/a.json").exists());
}

#[test]
fn keeps_the_file_when_trash_fails_or_the_file_changed() {
    let fixture = Fixture::new();
    let store = SpecStore::new(refuse);
    store.open(fixture.folder.path()).unwrap();
    let hash = fixture.hash("projects/admin/pages/a.json");

    let refused = store.locked().unwrap().trash_spec(&page("a"), &hash);
    let stale = fixture
        .store
        .locked()
        .unwrap()
        .trash_spec(&page("a"), "old");

    assert!(matches!(refused, Err(AppError::TrashFailed(_))));
    assert!(matches!(stale, Err(AppError::FileChanged { .. })));
    assert!(fixture.path("projects/admin/pages/a.json").is_file());
}

#[test]
fn moves_a_component_and_late_save_does_not_recreate_it() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/components/c.json", &text("c", "버튼"));
    fixture.open();
    let hash = fixture.hash("projects/admin/components/c.json");

    let moved = fixture
        .store
        .locked()
        .unwrap()
        .move_component(&id("c"), Some(&id("p1")), None, &hash)
        .unwrap();
    let late = fixture.save(&component(Some("p1"), "c"), &text("c", "늦음"), Some(&hash));

    assert_eq!(moved.spec_ref, component(None, "c"));
    assert_eq!(fixture.read("components/c.json"), text("c", "버튼"));
    assert!(!fixture.path("projects/admin/components/c.json").exists());
    assert!(matches!(late, Err(AppError::FileMissing(_))));
}

#[test]
fn moves_stopped_partway_leave_every_component_in_one_place() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/components/inner.json", &text("inner", "안"));
    fixture.write("projects/admin/components/outer.json", &text("outer", "밖"));
    fixture.open();
    let hash = fixture.hash("projects/admin/components/inner.json");

    // 안에 든 것부터 옮기고, 다음 것은 밖에서 바뀌어 멈춘다.
    let mut locked = fixture.store.locked().unwrap();
    locked
        .move_component(&id("inner"), Some(&id("p1")), None, &hash)
        .unwrap();
    let stopped = locked.move_component(&id("outer"), Some(&id("p1")), None, "old");
    drop(locked);

    assert!(stopped.is_err());
    let files = opened(&fixture.open());
    assert!(files.contains(&component(None, "inner")));
    assert!(files.contains(&component(Some("p1"), "outer")));
    assert!(!files.contains(&component(Some("p1"), "inner")));
}

#[test]
fn does_not_move_onto_or_next_to_the_same_id() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/components/c.json", &text("c", "1"));
    fixture.write("projects/customer/components/c.json", &text("c", "2"));
    fixture.write("components/d.json", &text("d", "3"));
    fixture.write("projects/admin/components/d.json", &text("d", "4"));
    fixture.open();
    let c = fixture.hash("projects/admin/components/c.json");
    let d = fixture.hash("components/d.json");
    let mut locked = fixture.store.locked().unwrap();

    let other = locked.move_component(&id("c"), Some(&id("p1")), None, &c);
    let onto = locked.move_component(&id("d"), None, Some(&id("p1")), &d);

    assert!(matches!(other, Err(AppError::DuplicateId(_))));
    assert!(matches!(onto, Err(AppError::FileExists(_))));
    drop(locked);
    assert_eq!(
        fixture.read("projects/admin/components/d.json"),
        text("d", "4")
    );
}

#[test]
fn rejects_ids_that_are_empty_or_leave_the_folder() {
    for bad in ["", "../a", "a/b", "A", "a.b", &"a".repeat(65)] {
        assert!(Id::new(bad).is_none(), "{bad:?}");
        let reference = json!({ "kind": "page", "projectId": "p1", "id": bad });
        assert!(serde_json::from_value::<SpecRef>(reference).is_err());
    }
    for bad in ["", ".", "..", "../a", "a/b"] {
        assert!(FolderName::new(bad).is_err(), "{bad:?}");
    }
}

#[test]
fn does_not_open_files_with_wrong_ids() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/pages/b.json", &text("other", "x"));
    fixture.write("projects/admin/pages/c.json", &text("", "x"));
    fixture.write("projects/admin/pages/d.json", &text("../a", "x"));
    fixture.write("projects/admin/pages/Bad Name.json", &text("e", "x"));
    fixture.write("projects/admin/pages/f.json", "{");

    let scan = fixture.open();

    let pages = "projects/admin/pages";
    assert_eq!(
        reasons(&scan),
        [
            (
                format!("{pages}/Bad Name.json").as_str(),
                ProblemReason::InvalidId
            ),
            (
                format!("{pages}/b.json").as_str(),
                ProblemReason::IdMismatch
            ),
            (format!("{pages}/c.json").as_str(), ProblemReason::InvalidId),
            (format!("{pages}/d.json").as_str(), ProblemReason::InvalidId),
            (
                format!("{pages}/f.json").as_str(),
                ProblemReason::InvalidJson
            ),
        ]
    );
    assert!(opened(&scan).contains(&page("a")));
    let wrong = fixture.save(&page("a"), &text("b", "x"), Some("hash"));
    assert!(matches!(wrong, Err(AppError::InvalidSpec(_))));
}

#[test]
fn does_not_open_or_write_a_newer_format() {
    let fixture = Fixture::new();
    let newer = "{\"formatVersion\": 3, \"id\": \"a\"}";
    fixture.write("projects/admin/pages/a.json", newer);
    let hash = hash_of(newer.as_bytes());

    let scan = fixture.open();
    let over = fixture.save(&page("a"), &text("a", "x"), Some(&hash));
    let newer_text = fixture.save(&page("b"), "{\"formatVersion\":3,\"id\":\"b\"}", None);

    assert_eq!(
        reasons(&scan),
        [("projects/admin/pages/a.json", ProblemReason::NewerFormat)]
    );
    assert!(matches!(over, Err(AppError::NewerFormat(_))));
    assert!(matches!(newer_text, Err(AppError::NewerFormat(_))));
    assert_eq!(fixture.read("projects/admin/pages/a.json"), newer);

    fixture.write("workspace.samwise", "{\"formatVersion\":3,\"id\":\"w1\"}");
    let workspace = fixture.store.open(fixture.folder.path());
    assert!(matches!(workspace, Err(AppError::NewerFormat(_))));
}

#[test]
fn leaves_out_only_the_broken_project() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/project.json", "{");
    fs::create_dir_all(fixture.path("projects/empty")).unwrap();

    let scan = fixture.open();

    assert_eq!(
        reasons(&scan),
        [
            ("projects/admin/project.json", ProblemReason::InvalidJson),
            (
                "projects/empty/project.json",
                ProblemReason::MissingProjectFile
            ),
        ]
    );
    let p2 = SpecRef::Project {
        project_id: id("p2"),
    };
    assert_eq!(opened(&scan), [p2]);
    assert_eq!(scan.projects.len(), 3);
}

#[test]
fn does_not_open_projects_that_share_an_id() {
    let fixture = Fixture::new();
    fixture.write("projects/customer/project.json", &text("p1", "복사"));

    let scan = fixture.open();

    let duplicate = ProblemReason::DuplicateProjectId;
    assert_eq!(
        reasons(&scan),
        [
            ("projects/admin/project.json", duplicate),
            ("projects/customer/project.json", duplicate),
        ]
    );
    assert!(scan.files.is_empty());
    let save = fixture.save(&page("b"), &text("b", "x"), None);
    assert!(matches!(save, Err(AppError::FileMissing(_))));
}

#[test]
fn does_not_follow_links_out_of_the_workspace() {
    let fixture = Fixture::new();
    let outside = TempDir::new().unwrap();
    let secret = outside.path().join("b.json");
    fs::write(&secret, text("b", "바깥")).unwrap();
    fs::write(outside.path().join("project.json"), text("p3", "바깥")).unwrap();
    symlink(&secret, fixture.path("projects/admin/pages/b.json")).unwrap();
    symlink(outside.path(), fixture.path("projects/linked")).unwrap();
    symlink(outside.path(), fixture.path("projects/admin/roles")).unwrap();

    let scan = fixture.open();

    let link = ProblemReason::Symlink;
    assert_eq!(
        reasons(&scan),
        [
            ("projects/linked", link),
            ("projects/admin/pages/b.json", link),
            ("projects/admin/roles", link),
        ]
    );
    let hash = hash_of(text("b", "바깥").as_bytes());
    let role = SpecRef::Role {
        project_id: id("p1"),
        id: id("r"),
    };
    let read = fixture.store.locked().unwrap().read(&page("b"));
    let save = fixture.save(&page("b"), &text("b", "덮기"), Some(&hash));
    let create = fixture.save(&role, &text("r", "x"), None);
    let trash = fixture
        .store
        .locked()
        .unwrap()
        .trash_spec(&page("b"), &hash);
    assert!(matches!(read, Err(AppError::Symlink(_))));
    assert!(matches!(save, Err(AppError::Symlink(_))));
    assert!(matches!(create, Err(AppError::Symlink(_))));
    assert!(matches!(trash, Err(AppError::Symlink(_))));
    assert_eq!(fs::read_to_string(&secret).unwrap(), text("b", "바깥"));
    assert!(!outside.path().join("r.json").exists());
}

#[test]
fn does_not_move_through_a_linked_folder() {
    let fixture = Fixture::new();
    let outside = TempDir::new().unwrap();
    fixture.write("components/c.json", &text("c", "버튼"));
    symlink(outside.path(), fixture.path("projects/admin/components")).unwrap();
    fixture.open();
    let hash = fixture.hash("components/c.json");

    let moved =
        fixture
            .store
            .locked()
            .unwrap()
            .move_component(&id("c"), None, Some(&id("p1")), &hash);

    assert!(matches!(moved, Err(AppError::Symlink(_))));
    assert!(fixture.path("components/c.json").is_file());
    assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
}

#[test]
fn does_not_save_into_a_folder_that_now_holds_another_project() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/project.json", &text("p9", "다른 것"));

    let save = fixture.save(&page("b"), &text("b", "x"), None);

    assert!(matches!(save, Err(AppError::FileMissing(_))));
}

#[test]
fn reports_outside_changes_but_not_its_own_writes() {
    let fixture = Fixture::new();
    fixture.write("components/c.json", &text("c", "버튼"));
    fixture.open();
    fixture.save(&page("b"), &text("b", "새 것"), None).unwrap();
    let hash = fixture.hash("components/c.json");
    fixture
        .store
        .locked()
        .unwrap()
        .move_component(&id("c"), None, Some(&id("p1")), &hash)
        .unwrap();
    assert!(fixture.store.poll_changes().is_none());

    fixture.write("projects/admin/pages/a.json", &text("a", "밖에서"));
    fs::remove_file(fixture.path("projects/admin/pages/b.json")).unwrap();
    let changes = fixture.store.poll_changes().unwrap();
    assert_eq!(changes.changed, [page("a")]);
    assert_eq!(changes.removed, [page("b")]);
    assert!(!changes.needs_reload);
    assert!(fixture.store.poll_changes().is_none());
}

#[test]
fn reports_changed_fonts() {
    let fixture = Fixture::new();
    let fonts = |fixture: &Fixture| fixture.store.poll_changes().map(|c| c.fonts_changed);

    fs::create_dir(fixture.path("fonts")).unwrap();
    fixture.write("fonts/a.ttf", "1");
    assert_eq!(fonts(&fixture), Some(true));
    assert_eq!(fonts(&fixture), None);
    fixture.write("fonts/a.ttf", "22");
    assert_eq!(fonts(&fixture), Some(true));
    fixture.write("fonts/license.txt", "x");
    assert_eq!(fonts(&fixture), None);
    fs::remove_file(fixture.path("fonts/a.ttf")).unwrap();
    assert_eq!(fonts(&fixture), Some(true));
}

#[test]
fn asks_to_reload_when_projects_or_problems_change() {
    let fixture = Fixture::new();
    fixture.write("projects/admin/project.json", "{");

    let changes = fixture.store.poll_changes().unwrap();

    assert!(changes.needs_reload);
    assert!(changes.removed.is_empty());
    // 그 프로젝트의 고친 문서는 계속 저장할 수 있다.
    let hash = fixture.hash("projects/admin/pages/a.json");
    let saved = fixture
        .save(&page("a"), &text("a", "저장"), Some(&hash))
        .unwrap();

    // 화면이 `needs_reload`를 받아 다시 읽은 뒤에도 같다.
    fixture.store.locked().unwrap().rescan().unwrap();
    fixture
        .save(&page("a"), &text("a", "다시 저장"), Some(&saved.hash))
        .unwrap();
}

#[test]
fn watcher_reports_changes_and_a_vanished_folder() {
    let parent = TempDir::new().unwrap();
    let root = parent.path().canonicalize().unwrap().join("workspace");
    fs::create_dir(&root).unwrap();
    fs::write(root.join("workspace.samwise"), text("w1", "w")).unwrap();
    let store = std::sync::Arc::new(SpecStore::new(remove));
    store.open(&root).unwrap();
    let (sender, receiver) = channel();
    let watched = std::sync::Arc::clone(&store);
    let _watcher = watch_folder(&root, move || {
        if let Some(changes) = watched.poll_changes() {
            sender.send(changes).unwrap();
        }
    })
    .unwrap();
    let next = || receiver.recv_timeout(Duration::from_secs(10)).unwrap();

    fs::write(root.join("workspace.samwise"), text("w1", "바뀜")).unwrap();
    assert_eq!(next().changed, [SpecRef::Workspace]);

    fs::rename(&root, parent.path().join("elsewhere")).unwrap();
    assert!(next().workspace_missing);
}
