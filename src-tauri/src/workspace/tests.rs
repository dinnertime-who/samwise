use std::fs;
use std::path::Path;

use serde_json::Value;
use tempfile::TempDir;

use super::app_state::AppStateStore;
use super::folder_check::{FolderCheck, FoundWorkspace, check_folder};
use super::folder_start::{default_parent, nearest_folder};
use super::manifest::WORKSPACE_FILE;
use super::open::{OpenedWorkspace, create_workspace, create_workspace_here, open_workspace};
use super::open_request::OpenRequests;
use crate::error::{AppError, BrokenReason};

/// `parent` 아래에 '회사 명세'를 만들고 안에 `docs` 폴더를 둔다.
fn workspace(parent: &TempDir) -> OpenedWorkspace {
    let opened = create_workspace(parent.path(), "회사 명세").unwrap();
    fs::create_dir(Path::new(&opened.path).join("docs")).unwrap();
    opened
}

#[test]
fn creates_a_folder_with_only_the_workspace_file() {
    let parent = TempDir::new().unwrap();
    let opened = create_workspace(parent.path(), "회사 명세").unwrap();

    let root = parent.path().canonicalize().unwrap().join("회사 명세");
    assert_eq!(opened.path, root.display().to_string());
    assert_eq!(opened.name, "회사 명세");
    let names: Vec<_> = fs::read_dir(&root)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(names, [WORKSPACE_FILE]);
    let text = fs::read_to_string(root.join(WORKSPACE_FILE)).unwrap();
    let json: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(json["name"], "회사 명세");
    assert_eq!(open_workspace(&root).unwrap().id, opened.id);

    fs::create_dir(parent.path().join("받은 폴더")).unwrap();
    let taken = create_workspace(parent.path(), "받은 폴더");
    assert!(matches!(taken, Err(AppError::FolderExists(_))));
    let outside = create_workspace(parent.path(), "../밖");
    assert!(matches!(outside, Err(AppError::InvalidName(_))));
}

#[test]
fn does_not_create_a_workspace_over_or_inside_another() {
    let parent = TempDir::new().unwrap();
    let opened = workspace(&parent);
    let root = Path::new(&opened.path);
    let inner = root.join("docs");
    let before = fs::read(root.join(WORKSPACE_FILE)).unwrap();

    let refused = [
        create_workspace(parent.path(), "회사 명세"),
        create_workspace(root, "안쪽"),
        create_workspace(&inner, "안쪽"),
        create_workspace_here(root, "명세"),
        create_workspace_here(&inner, "명세"),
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
    let opened = workspace(&parent);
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
    let inner = root.join("docs");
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
    fs::write(inner.join("a.json"), "{}").unwrap();
    let other = check_folder(&inner.join("a.json"));
    assert!(matches!(other, Err(AppError::NotFolder(_))));
}

#[test]
fn starts_beside_the_latest_workspace_that_still_exists() {
    let home = TempDir::new().unwrap();
    let state = AppStateStore::new(&home.path().join("data"));
    let recent = |state: &AppStateStore| state.load().recent_workspaces;
    let default = home.path().join("Samwise");
    assert_eq!(default_parent(&recent(&state), home.path()), default);

    let opened = workspace(&home);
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
    let parent = home.path().join("Samwise");

    let too_long = "가".repeat(200);
    assert!(create_workspace(&parent, &too_long).is_err());
    // 위치의 바로 위 폴더까지 없으면 만들지 않는다.
    assert!(create_workspace(&parent.join("없는/위치"), "명세").is_err());
    assert!(!parent.exists());

    create_workspace(&parent, "명세").unwrap();
    assert!(parent.join("명세").join(WORKSPACE_FILE).is_file());

    // 아직 없는 위치라도 워크스페이스 안이면 막는다.
    let nested = create_workspace(&parent.join("명세/새 폴더"), "안쪽");
    assert!(matches!(nested, Err(AppError::AlreadyWorkspace(_))));
}

#[test]
fn a_broken_workspace_file_still_marks_the_folder() {
    let folder = TempDir::new().unwrap();
    let file = folder.path().join(WORKSPACE_FILE);
    let open_with = |text: &str| {
        fs::write(&file, text).unwrap();
        open_workspace(folder.path())
    };

    assert!(matches!(
        open_with("{"),
        Err(AppError::WorkspaceBroken(BrokenReason::InvalidJson))
    ));
    assert!(matches!(
        open_with(r#"{"formatVersion":1,"id":"../x","name":""}"#),
        Err(AppError::WorkspaceBroken(BrokenReason::InvalidId))
    ));
    assert!(matches!(
        open_with(r#"{"formatVersion":99}"#),
        Err(AppError::NewerFormat(_))
    ));
    let check = check_folder(folder.path()).unwrap();
    assert!(matches!(check, FolderCheck::Workspace { .. }));
    let made = create_workspace_here(folder.path(), "명세");
    assert!(matches!(made, Err(AppError::AlreadyWorkspace(_))));

    // 전의 앱이 만든 파일
    let old = open_with(r#"{"formatVersion":1,"id":"w1","name":"전 명세"}"#).unwrap();
    assert_eq!(old.name, "전 명세");
}

#[test]
fn creates_a_workspace_in_a_chosen_folder_only_once() {
    let folder = TempDir::new().unwrap();
    let empty = open_workspace(folder.path());
    assert!(matches!(empty, Err(AppError::NotWorkspace(_))));

    create_workspace_here(folder.path(), "명세").unwrap();
    let again = create_workspace_here(folder.path(), "명세");

    assert!(matches!(again, Err(AppError::AlreadyWorkspace(_))));
    let missing = open_workspace(&folder.path().join("none"));
    assert!(matches!(missing, Err(AppError::FolderMissing(_))));
}

#[test]
fn a_double_clicked_workspace_file_asks_to_open_its_folder_once() {
    let parent = TempDir::new().unwrap();
    let opened = workspace(&parent);
    let root = Path::new(&opened.path);
    let requests = OpenRequests::default();

    assert!(!requests.push([root.join("docs/a.json"), "--flag".into()]));
    assert_eq!(requests.take(), None);
    assert!(requests.push([root.join("workspace.samwise")]));
    assert!(!requests.push(["--dev-driver".into()]));
    assert_eq!(requests.take().as_deref(), Some(root));
    assert_eq!(requests.take(), None);
}

#[cfg(unix)]
#[test]
fn follows_a_link_to_the_folder_but_not_a_linked_workspace_file() {
    use std::os::unix::fs::symlink;

    let parent = TempDir::new().unwrap();
    let opened = workspace(&parent);
    let link = parent.path().join("link");
    symlink(&opened.path, &link).unwrap();
    let requests = OpenRequests::default();
    assert!(requests.push([link.join("workspace.samwise")]));
    assert_eq!(requests.take(), Some(opened.path.clone().into()));

    let other = TempDir::new().unwrap();
    let file = Path::new(&opened.path).join(WORKSPACE_FILE);
    symlink(file, other.path().join(WORKSPACE_FILE)).unwrap();
    assert!(matches!(
        open_workspace(other.path()),
        Err(AppError::WorkspaceBroken(BrokenReason::Symlink))
    ));
}

#[test]
fn remembers_recent_workspaces_and_finds_a_moved_one() {
    let parent = TempDir::new().unwrap();
    let data = TempDir::new().unwrap();
    let app_state = AppStateStore::new(data.path());
    let first = workspace(&parent);
    app_state.record_opened(&first).unwrap();
    let second = create_workspace(parent.path(), "둘째").unwrap();
    app_state.record_opened(&second).unwrap();

    let moved = parent.path().join("moved");
    fs::rename(&first.path, &moved).unwrap();
    let state = app_state.load();
    assert_eq!(state.recent_workspaces[0].path, second.path);
    assert!(state.recent_workspaces[1].missing);
    let wrong = app_state.relocate(&first.path, Path::new(&second.path));
    assert!(matches!(wrong, Err(AppError::DifferentWorkspace)));

    let state = app_state.relocate(&first.path, &moved).unwrap();
    assert!(!state.recent_workspaces[1].missing);
    let state = app_state.forget(&second.path).unwrap();
    assert_eq!(state.recent_workspaces.len(), 1);
    assert_eq!(state.last_workspace_path, None);
    assert!(Path::new(&second.path).is_dir());
}

#[test]
fn keeps_the_recent_list_of_the_earlier_app_and_starts_over_when_broken() {
    let data = TempDir::new().unwrap();
    let file = data.path().join("state.json");
    let app_state = AppStateStore::new(data.path());
    fs::write(
        &file,
        r#"{"recentWorkspaces":[{"id":"w1","name":"전 명세","path":"/none","projectCount":2,
        "missing":false,"lastProjectId":"p1"}],"lastWorkspacePath":"/none",
        "componentList":{"scope":"all","sort":"name"},"onboarding":{"tour":"done"}}"#,
    )
    .unwrap();
    let state = app_state.load();
    assert_eq!(state.recent_workspaces[0].name, "전 명세");
    assert!(state.recent_workspaces[0].missing);

    fs::write(&file, "{broken").unwrap();
    assert!(app_state.load().recent_workspaces.is_empty());
}
