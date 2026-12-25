use std::fs;
use std::path::Path;

use serde_json::Value;
use tempfile::TempDir;

use super::app_state::{AppStatePatch, AppStateStore, ComponentList, Onboarding, Scope, Tour};
use super::folder_check::{FolderCheck, FoundWorkspace, check_folder};
use super::folder_start::{default_parent, nearest_folder};
use super::open::{
    FirstProject, OpenedWorkspace, create_workspace, create_workspace_here, open_workspace,
};
use super::open_request::OpenRequests;
use super::projects::{create_project, reset_project_id, trash_folder, trashable_folder};
use crate::error::{AppError, Result};
use crate::spec_files::{Id, ProblemReason, SpecRef, SpecStore, WORKSPACE_FILE};

fn remove(path: &Path) -> Result<()> {
    fs::remove_dir_all(path).map_err(|error| AppError::TrashFailed(error.to_string()))
}

fn trash_project(store: &SpecStore, project_id: &Id) -> Result<OpenedWorkspace> {
    let mut locked = store.locked()?;
    let folder = trashable_folder(&locked, project_id)?;
    trash_folder(&mut locked, &folder)
}

const FIRST: FirstProject<'static> = FirstProject {
    name: "관리자 웹",
    folder: "admin",
};

fn workspace(parent: &TempDir) -> (SpecStore, super::open::OpenedWorkspace) {
    let store = SpecStore::new(remove);
    let opened = create_workspace(&store, parent.path(), "회사 명세", &FIRST).unwrap();
    (store, opened)
}

fn json(text: &str) -> Value {
    serde_json::from_str(text).unwrap()
}

#[test]
fn creates_a_workspace_with_its_first_project() {
    let parent = TempDir::new().unwrap();

    let (store, opened) = workspace(&parent);

    let root = parent.path().canonicalize().unwrap().join("회사 명세");
    assert_eq!(opened.path, root.display().to_string());
    assert_eq!(json(&opened.workspace.text)["name"], "회사 명세");
    assert_eq!(json(&opened.files[0].text)["name"], "관리자 웹");
    assert!(opened.problems.is_empty());
    for kind in ["components", "pages", "roles", "scenarios"] {
        assert!(root.join("projects/admin").join(kind).is_dir());
    }
    assert!(root.join("fonts").is_dir() && root.join("components").is_dir());
    fs::create_dir(parent.path().join("받은 폴더")).unwrap();
    let taken = create_workspace(&store, parent.path(), "받은 폴더", &FIRST);
    assert!(matches!(taken, Err(AppError::FolderExists(_))));
}

#[test]
fn does_not_create_a_workspace_over_or_inside_another() {
    let parent = TempDir::new().unwrap();
    let (store, opened) = workspace(&parent);
    let root = Path::new(&opened.path);
    let inner = root.join("projects/admin/pages");
    let before = fs::read(root.join(WORKSPACE_FILE)).unwrap();

    let refused = [
        create_workspace(&store, parent.path(), "회사 명세", &FIRST),
        create_workspace(&store, root, "안쪽", &FIRST),
        create_workspace(&store, &inner, "안쪽", &FIRST),
        create_workspace_here(&store, root, "명세", &FIRST),
        create_workspace_here(&store, &inner, "명세", &FIRST),
    ];

    for result in refused {
        let Err(AppError::AlreadyWorkspace(path)) = result else {
            panic!("막지 않았습니다");
        };
        assert_eq!(path, opened.path);
    }
    assert_eq!(fs::read(root.join(WORKSPACE_FILE)).unwrap(), before);
    assert!(!root.join("안쪽").exists() && !inner.join("안쪽").exists());
}

#[test]
fn tells_what_a_chosen_folder_is() {
    let parent = TempDir::new().unwrap();
    let (_, opened) = workspace(&parent);
    let root = Path::new(&opened.path);
    let path = |folder: &Path| folder.canonicalize().unwrap().display().to_string();
    let workspaces = || {
        vec![FoundWorkspace {
            path: opened.path.clone(),
            name: "회사 명세".to_owned(),
        }]
    };

    assert_eq!(
        check_folder(root).unwrap(),
        FolderCheck::Workspace { path: path(root) }
    );
    let inner = root.join("projects");
    assert_eq!(
        check_folder(&inner).unwrap(),
        FolderCheck::Inside {
            path: path(&inner),
            workspaces: workspaces()
        }
    );
    assert_eq!(
        check_folder(parent.path()).unwrap(),
        FolderCheck::Contains {
            path: path(parent.path()),
            workspaces: workspaces()
        }
    );
    let plain = parent.path().join("빈 폴더");
    fs::create_dir(&plain).unwrap();
    assert_eq!(
        check_folder(&plain).unwrap(),
        FolderCheck::Plain { path: path(&plain) }
    );
    let missing = check_folder(&parent.path().join("없음"));
    assert!(matches!(missing, Err(AppError::FolderMissing(_))));
    // 끌어다 놓은 파일
    assert_eq!(
        check_folder(&root.join(WORKSPACE_FILE)).unwrap(),
        FolderCheck::Workspace { path: path(root) }
    );
    let other = check_folder(&root.join("projects/admin/project.json"));
    assert!(matches!(other, Err(AppError::NotFolder(_))));
}

#[test]
fn starts_beside_the_latest_workspace_that_still_exists() {
    let home = TempDir::new().unwrap();
    let state = AppStateStore::new(&home.path().join("data"));
    let recent = |state: &AppStateStore| state.load().recent_workspaces;
    let default = home.path().join("Samwise");
    assert_eq!(default_parent(&recent(&state), home.path()), default);

    let (_, opened) = workspace(&home);
    state.record_opened(&opened).unwrap();
    let beside = Path::new(&opened.path).parent().unwrap();
    assert_eq!(default_parent(&recent(&state), home.path()), beside);

    fs::remove_dir_all(&opened.path).unwrap();
    assert_eq!(default_parent(&recent(&state), home.path()), default);
    assert_eq!(nearest_folder(&default.join("a")), Some(home.path()));
}

#[test]
fn creates_the_default_parent_and_removes_it_when_it_fails() {
    let home = TempDir::new().unwrap();
    let store = SpecStore::new(remove);
    let parent = home.path().join("Samwise");

    let too_long = "가".repeat(200);
    let failed = create_workspace(&store, &parent, &too_long, &FIRST);
    assert!(failed.is_err());
    assert!(!parent.exists());

    create_workspace(&store, &parent, "명세", &FIRST).unwrap();
    assert!(parent.join("명세").join(WORKSPACE_FILE).is_file());

    // 아직 없는 위치라도 워크스페이스 안이면 막는다.
    let nested = create_workspace(&store, &parent.join("명세/새 폴더"), "안쪽", &FIRST);
    assert!(matches!(nested, Err(AppError::AlreadyWorkspace(_))));
}

#[test]
fn a_broken_workspace_file_still_marks_the_folder() {
    let folder = TempDir::new().unwrap();
    fs::write(folder.path().join(WORKSPACE_FILE), "{").unwrap();
    let store = SpecStore::new(remove);

    let check = check_folder(folder.path()).unwrap();
    assert!(matches!(check, FolderCheck::Workspace { .. }));
    let made = create_workspace_here(&store, folder.path(), "명세", &FIRST);
    assert!(matches!(made, Err(AppError::AlreadyWorkspace(_))));
}

#[test]
fn creates_a_workspace_in_a_chosen_folder_only_once() {
    let folder = TempDir::new().unwrap();
    let store = SpecStore::new(remove);
    let empty = open_workspace(&store, folder.path());
    assert!(matches!(empty, Err(AppError::NotWorkspace(_))));

    create_workspace_here(&store, folder.path(), "명세", &FIRST).unwrap();
    let again = create_workspace_here(&store, folder.path(), "명세", &FIRST);

    assert!(matches!(again, Err(AppError::AlreadyWorkspace(_))));
    let missing = open_workspace(&store, &folder.path().join("none"));
    assert!(matches!(missing, Err(AppError::FolderMissing(_))));
}

#[test]
fn a_double_clicked_workspace_file_asks_to_open_its_folder_once() {
    let parent = TempDir::new().unwrap();
    let (_, opened) = workspace(&parent);
    let root = Path::new(&opened.path);
    let requests = OpenRequests::default();

    assert!(!requests.push([root.join("projects/admin/project.json"), "--flag".into()]));
    assert_eq!(requests.take(), None);
    assert!(requests.push([root.join("workspace.samwise")]));
    assert!(!requests.push(["--dev-driver".into()]));
    assert_eq!(requests.take().as_deref(), Some(root));
    assert_eq!(requests.take(), None);
}

#[cfg(unix)]
#[test]
fn a_requested_folder_matches_the_opened_path_through_a_link() {
    let parent = TempDir::new().unwrap();
    let (_, opened) = workspace(&parent);
    let link = parent.path().join("link");
    std::os::unix::fs::symlink(&opened.path, &link).unwrap();
    let requests = OpenRequests::default();
    assert!(requests.push([link.join("workspace.samwise")]));
    assert_eq!(requests.take(), Some(opened.path.into()));
}

#[test]
fn creates_and_trashes_projects_but_keeps_the_last_one() {
    let parent = TempDir::new().unwrap();
    let (store, opened) = workspace(&parent);
    let first = opened.projects[0].id.clone().unwrap();
    let last = trash_project(&store, &first);
    assert!(matches!(last, Err(AppError::LastProject)));

    let text = "{\"formatVersion\":1,\"id\":\"p2\",\"name\":\"고객\"}";
    let taken = create_project(&store, "admin", text);
    let outside = create_project(&store, "../x", text);
    let added = create_project(&store, "customer", text).unwrap();
    let same_id = create_project(&store, "other", text);
    let removed = trash_project(&store, &first).unwrap();

    assert!(matches!(taken, Err(AppError::FolderExists(_))));
    assert!(matches!(outside, Err(AppError::InvalidName(_))));
    assert!(matches!(same_id, Err(AppError::DuplicateId(_))));
    assert_eq!(added.projects.len(), 2);
    assert_eq!(removed.projects.len(), 1);
    assert_eq!(removed.projects[0].id, Id::new("p2"));
    let gone = Path::new(&opened.path).join("projects/admin");
    assert!(!gone.exists());

    // 지운 프로젝트의 늦은 '다시 저장'은 폴더를 되살리지 않는다.
    let trashed = SpecRef::Project {
        project_id: first.clone(),
    };
    let contents = format!("{{\"formatVersion\":1,\"id\":\"{}\"}}", first.as_str());
    let late = store.locked().unwrap().save(&trashed, &contents, None);
    assert!(matches!(late, Err(AppError::FileMissing(_))));
    assert!(!gone.exists());
}

#[test]
fn resets_the_id_of_only_the_chosen_folder() {
    let parent = TempDir::new().unwrap();
    let (store, opened) = workspace(&parent);
    let projects = Path::new(&opened.path).join("projects");
    let copied = "{\n\t\"name\": \"id\",  \"id\": \"p1\",\n  \"formatVersion\": 1, \"z\": {\"id\": \"p1\"}\n}";
    for folder in ["admin", "copy"] {
        fs::create_dir_all(projects.join(folder)).unwrap();
        fs::write(projects.join(folder).join("project.json"), copied).unwrap();
    }

    let reset = reset_project_id(&store, "copy").unwrap();

    let read = |folder: &str| fs::read_to_string(projects.join(folder).join("project.json"));
    assert_eq!(read("admin").unwrap(), copied);
    let new_id = reset.projects[1].id.clone().unwrap();
    assert_eq!(
        read("copy").unwrap(),
        copied.replacen("\"p1\"", &format!("\"{}\"", new_id.as_str()), 1)
    );
    assert!(
        reset
            .problems
            .iter()
            .all(|problem| problem.reason != ProblemReason::DuplicateProjectId)
    );
}

#[test]
fn remembers_recent_workspaces_and_finds_a_moved_one() {
    let parent = TempDir::new().unwrap();
    let data = TempDir::new().unwrap();
    let app_state = AppStateStore::new(data.path());
    let (store, first) = workspace(&parent);
    app_state.record_opened(&first).unwrap();
    app_state
        .remember_project(&first.path, Id::new("p1").unwrap())
        .unwrap();
    let second = create_workspace(&store, parent.path(), "둘째", &FIRST).unwrap();
    app_state.record_opened(&second).unwrap();

    let moved = parent.path().join("moved");
    fs::rename(&first.path, &moved).unwrap();
    let state = app_state.load();
    assert_eq!(state.recent_workspaces[0].path, second.path);
    assert!(state.recent_workspaces[1].missing);
    let wrong = app_state.relocate(&first.path, Path::new(&second.path));
    assert!(matches!(wrong, Err(AppError::DifferentWorkspace)));

    let state = app_state.relocate(&first.path, &moved).unwrap();
    let found = &state.recent_workspaces[1];
    assert!(!found.missing);
    assert_eq!(found.last_project_id, Id::new("p1"));
    let state = app_state.forget(&second.path).unwrap();
    assert_eq!(state.recent_workspaces.len(), 1);
    assert_eq!(state.last_workspace_path, None);
    assert!(Path::new(&second.path).is_dir());
}

#[test]
fn patches_do_not_overwrite_other_fields_and_broken_state_starts_over() {
    let data = TempDir::new().unwrap();
    fs::write(data.path().join("state.json"), "{broken").unwrap();
    let app_state = AppStateStore::new(data.path());
    assert!(app_state.load().recent_workspaces.is_empty());

    std::thread::scope(|scope| {
        scope.spawn(|| {
            app_state.update(AppStatePatch {
                component_list: Some(ComponentList {
                    scope: Scope::Project,
                    ..ComponentList::default()
                }),
                onboarding: None,
            })
        });
        scope.spawn(|| {
            app_state.update(AppStatePatch {
                component_list: None,
                onboarding: Some(Onboarding {
                    tour: Tour::Done,
                    ..Onboarding::default()
                }),
            })
        });
    });

    let state = AppStateStore::new(data.path()).load();
    assert!(matches!(state.component_list.scope, Scope::Project));
    assert!(matches!(state.onboarding.tour, Tour::Done));
}
