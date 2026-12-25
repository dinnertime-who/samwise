use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};

use tauri::http::{Request, Response};
use tauri::{
    AppHandle, Emitter, Manager, State, UriSchemeContext, UriSchemeResponder, WebviewWindow, Wry,
};
use tauri_plugin_dialog::DialogExt;

use super::app_files;
use super::app_state::{AppState, AppStatePatch, AppStateStore};
use super::deletion::{DeletionPreview, Device};
use super::folder_check::{self, FolderCheck};
use super::folder_start::{self, nearest_folder};
use super::open::{self, FirstProject, OpenedWorkspace};
pub use super::open_request::OpenRequests;
use super::projects;
use crate::cleanup::Cleanup;
use crate::error::{AppError, Result};
use crate::inspector::{Results, Runner};
use crate::run_approval::Approvals;
use crate::secrets::SecretStore;
use crate::spec_files::commands::reveal;
use crate::spec_files::{FolderWatcher, Id, SpecRef, SpecStore, move_to_trash, watch_folder};
use crate::webview::app_origin;

const CHANGED_EVENT: &str = "workspace-changed";
const OPEN_REQUESTED_EVENT: &str = "open-requested";

pub struct Workspaces {
    app_state: AppStateStore,
    watcher: Mutex<Option<FolderWatcher>>,
}

/// 명령이 쓰는 상태를 앱에 등록한다.
pub fn manage(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Arc::new(SpecStore::new(move_to_trash)));
    let app_data = app.path().app_data_dir()?;
    app.manage(Arc::new(Cleanup::new(&app_data)));
    app.manage(Workspaces {
        app_state: AppStateStore::new(&app_data),
        watcher: Mutex::new(None),
    });
    Ok(())
}

fn store(app: &AppHandle) -> Arc<SpecStore> {
    Arc::clone(&app.state::<Arc<SpecStore>>())
}

fn device(app: &AppHandle) -> Result<Device> {
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::WriteFailed(error.to_string()))?;
    Ok(Device {
        approvals: Approvals::new(&app_data),
        results: Results::new(&app_data),
        secrets: Arc::clone(&app.state::<Arc<dyn SecretStore>>()),
        cleanup: Arc::clone(&app.state::<Arc<Cleanup>>()),
    })
}

/// 미뤄 둔 지우기를 이어서 한다. 보안 저장소가 창을 띄울 수 있어 다른 스레드에서 한다.
pub fn resume_cleanup(app: &AppHandle, opened: Option<(PathBuf, Id)>) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let opened = opened.as_ref().map(|(root, id)| (root.as_path(), id));
        if let Err(error) = device(&app).and_then(|device| device.resume(opened)) {
            eprintln!("{error}");
        }
    });
}

/// `samwise-file` 주소의 요청. 메인 스레드에서 불리므로 읽기는 다른 스레드에서 한다.
pub fn serve_app_file(
    context: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let app = context.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        // 저장 잠금은 폴더를 알아내는 동안에만 잡는다.
        let open = store(&app)
            .locked()
            .ok()
            .map(|locked| (locked.root().to_path_buf(), locked.workspace_id().clone()));
        let image = |path: &str| {
            let (_, workspace_id) = open.as_ref()?;
            app.try_state::<Arc<Runner>>()?.image(workspace_id, path)
        };
        let response: Response<Vec<u8>> = app_files::respond(
            open.as_ref().map(|(root, _)| root.as_path()),
            &image,
            request.method(),
            request.uri().path(),
            &app_origin(&app),
        );
        responder.respond(response);
    });
}

/// 연 워크스페이스를 기억하고 지켜본다. 둘 다 실패해도 연 것은 쓸 수 있어 알리기만 한다.
fn opened(app: &AppHandle, opened: OpenedWorkspace) -> OpenedWorkspace {
    let workspaces = app.state::<Workspaces>();
    if let Err(error) = workspaces.app_state.record_opened(&opened) {
        eprintln!("{error}");
    }
    resume_cleanup(app, Some((PathBuf::from(&opened.path), opened.id.clone())));
    let watched = app.clone();
    let watcher = watch_folder(Path::new(&opened.path), move || {
        if let Some(changes) = store(&watched).poll_changes()
            && let Err(error) = watched.emit(CHANGED_EVENT, changes)
        {
            eprintln!("{error}");
        }
    });
    let watcher = watcher.map_err(|error| eprintln!("{error}")).ok();
    *workspaces
        .watcher
        .lock()
        .unwrap_or_else(PoisonError::into_inner) = watcher;
    opened
}

fn default_parent(app: &AppHandle) -> Result<PathBuf> {
    let home = app
        .path()
        .home_dir()
        .map_err(|error| AppError::ReadFailed(error.to_string()))?;
    let recent = app.state::<Workspaces>().app_state.load().recent_workspaces;
    Ok(folder_start::default_parent(&recent, &home))
}

/// 새 워크스페이스를 만들 기본 위치. 아직 없는 폴더일 수 있다.
#[tauri::command(async)]
pub fn default_workspace_parent(app: AppHandle) -> Result<String> {
    Ok(default_parent(&app)?.display().to_string())
}

/// 고르기 창을 앱 창에 붙여 띄운다. `start`가 없으면 새 워크스페이스의 기본 위치에서 연다.
#[tauri::command(async)]
pub fn choose_folder(
    window: WebviewWindow,
    title: String,
    start: Option<PathBuf>,
) -> Result<Option<String>> {
    let app = window.app_handle();
    let start = match start {
        Some(start) => start,
        None => default_parent(app)?,
    };
    let mut dialog = app.dialog().file().set_title(title).set_parent(&window);
    if let Some(start) = nearest_folder(&start) {
        dialog = dialog.set_directory(start);
    }
    let Some(folder) = dialog.blocking_pick_folder() else {
        return Ok(None);
    };
    let path: PathBuf = folder
        .into_path()
        .map_err(|error| AppError::ReadFailed(error.to_string()))?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command(async)]
pub fn check_folder(path: PathBuf) -> Result<FolderCheck> {
    folder_check::check_folder(&path)
}

/// 앱 밖에서 연 파일을 받아 두고 화면에 알린다. 화면이 아직 없으면 켜진 뒤 가져간다.
pub fn request_open(app: &AppHandle, files: impl IntoIterator<Item = PathBuf>) {
    if app.state::<OpenRequests>().push(files)
        && let Err(error) = app.emit(OPEN_REQUESTED_EVENT, ())
    {
        eprintln!("{error}");
    }
}

#[tauri::command]
pub fn take_open_request(requests: State<'_, OpenRequests>) -> Option<String> {
    requests.take().map(|folder| folder.display().to_string())
}

#[tauri::command(async)]
pub fn create_workspace(
    app: AppHandle,
    parent: PathBuf,
    name: String,
    project_name: String,
    project_folder: String,
) -> Result<OpenedWorkspace> {
    let project = FirstProject {
        name: &project_name,
        folder: &project_folder,
    };
    let workspace = open::create_workspace(&store(&app), &parent, &name, &project)?;
    Ok(opened(&app, workspace))
}

#[tauri::command(async)]
pub fn create_workspace_here(
    app: AppHandle,
    path: PathBuf,
    name: String,
    project_name: String,
    project_folder: String,
) -> Result<OpenedWorkspace> {
    let project = FirstProject {
        name: &project_name,
        folder: &project_folder,
    };
    let workspace = open::create_workspace_here(&store(&app), &path, &name, &project)?;
    Ok(opened(&app, workspace))
}

#[tauri::command(async)]
pub fn open_workspace(app: AppHandle, path: PathBuf) -> Result<OpenedWorkspace> {
    let workspace = open::open_workspace(&store(&app), &path)?;
    Ok(opened(&app, workspace))
}

#[tauri::command(async)]
pub fn reload_workspace(app: AppHandle) -> Result<OpenedWorkspace> {
    open::reload_workspace(&store(&app))
}

#[tauri::command(async)]
pub fn close_workspace(app: AppHandle) {
    *app.state::<Workspaces>()
        .watcher
        .lock()
        .unwrap_or_else(PoisonError::into_inner) = None;
    store(&app).close();
}

/// 프로젝트가 바뀌면 최근 목록의 프로젝트 수도 고친다.
fn record_projects(app: &AppHandle, workspace: OpenedWorkspace) -> OpenedWorkspace {
    if let Err(error) = app
        .state::<Workspaces>()
        .app_state
        .record_opened(&workspace)
    {
        eprintln!("{error}");
    }
    workspace
}

#[tauri::command(async)]
pub fn create_project(app: AppHandle, folder: String, text: String) -> Result<OpenedWorkspace> {
    let workspace = projects::create_project(&store(&app), &folder, &text)?;
    Ok(record_projects(&app, workspace))
}

#[tauri::command(async)]
pub fn reset_project_id(app: AppHandle, folder: String) -> Result<OpenedWorkspace> {
    projects::reset_project_id(&store(&app), &folder)
}

#[tauri::command(async)]
pub fn trash_project(app: AppHandle, project_id: Id) -> Result<OpenedWorkspace> {
    let runner = app.state::<Arc<Runner>>();
    let hold = runner.hold()?;
    let workspace = device(&app)?.trash_project(&hold, &store(&app), &project_id)?;
    runner.discard_canceled(|key| key.project_id == project_id);
    Ok(record_projects(&app, workspace))
}

/// 시나리오와 권한은 이 기기의 것도 함께 지우고, 검수 중에는 지우지 않는다.
#[tauri::command(async)]
pub fn trash_spec(app: AppHandle, r#ref: SpecRef, expected_hash: String) -> Result<()> {
    if !matches!(r#ref, SpecRef::Scenario { .. } | SpecRef::Role { .. }) {
        return store(&app).locked()?.trash_spec(&r#ref, &expected_hash);
    }
    let runner = app.state::<Arc<Runner>>();
    let hold = runner.hold()?;
    device(&app)?.trash_spec(&hold, &store(&app), &r#ref, &expected_hash)?;
    if let SpecRef::Scenario { project_id, id } = &r#ref {
        runner.discard_canceled(|key| key.project_id == *project_id && key.scenario_id == *id);
    }
    Ok(())
}

/// 프로젝트는 `{ kind: "project" }`로 묻는다.
#[tauri::command(async)]
pub fn deletion_preview(app: AppHandle, r#ref: SpecRef) -> Result<DeletionPreview> {
    device(&app)?.preview(&store(&app), &r#ref)
}

#[tauri::command(async)]
pub fn reveal_workspace(app: AppHandle) -> Result<()> {
    let root = store(&app).locked()?.root().to_path_buf();
    reveal(&root)
}

#[tauri::command(async)]
pub fn load_app_state(workspaces: State<'_, Workspaces>) -> Result<AppState> {
    Ok(workspaces.app_state.load())
}

#[tauri::command(async)]
pub fn update_app_state(
    workspaces: State<'_, Workspaces>,
    patch: AppStatePatch,
) -> Result<AppState> {
    workspaces.app_state.update(patch)
}

#[tauri::command(async)]
pub fn forget_recent_workspace(
    workspaces: State<'_, Workspaces>,
    path: String,
) -> Result<AppState> {
    workspaces.app_state.forget(&path)
}

#[tauri::command(async)]
pub fn relocate_recent_workspace(
    workspaces: State<'_, Workspaces>,
    from: String,
    to: PathBuf,
) -> Result<AppState> {
    workspaces.app_state.relocate(&from, &to)
}

#[tauri::command(async)]
pub fn remember_project(app: AppHandle, project_id: Id) -> Result<AppState> {
    let path = store(&app).locked()?.root().display().to_string();
    app.state::<Workspaces>()
        .app_state
        .remember_project(&path, project_id)
}
