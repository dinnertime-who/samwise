use std::path::PathBuf;

use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use super::app_state::{AppState, AppStateStore};
use super::folder_check::{self, FolderCheck};
use super::folder_start::{self, nearest_folder};
use super::open::{self, OpenedWorkspace};
pub use super::open_request::OpenRequests;
use crate::error::{AppError, Result};

const OPEN_REQUESTED_EVENT: &str = "open-requested";

/// 명령이 쓰는 상태를 앱에 등록한다.
pub fn manage(app: &AppHandle) -> tauri::Result<()> {
    app.manage(AppStateStore::new(&app.path().app_data_dir()?));
    Ok(())
}

/// 연 워크스페이스를 기억한다. 실패해도 연 것은 쓸 수 있어 알리기만 한다.
fn remembered(state: &AppStateStore, opened: OpenedWorkspace) -> OpenedWorkspace {
    if let Err(error) = state.record_opened(&opened) {
        eprintln!("{error}");
    }
    opened
}

fn default_parent(app: &AppHandle) -> Result<PathBuf> {
    let home = app
        .path()
        .home_dir()
        .map_err(|error| AppError::ReadFailed(error.to_string()))?;
    let recent = app.state::<AppStateStore>().load().recent_workspaces;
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
    state: State<'_, AppStateStore>,
    parent: PathBuf,
    name: String,
) -> Result<OpenedWorkspace> {
    let opened = open::create_workspace(&parent, &name)?;
    Ok(remembered(&state, opened))
}

#[tauri::command(async)]
pub fn create_workspace_here(
    state: State<'_, AppStateStore>,
    path: PathBuf,
    name: String,
) -> Result<OpenedWorkspace> {
    let opened = open::create_workspace_here(&path, &name)?;
    Ok(remembered(&state, opened))
}

#[tauri::command(async)]
pub fn open_workspace(state: State<'_, AppStateStore>, path: PathBuf) -> Result<OpenedWorkspace> {
    let opened = open::open_workspace(&path)?;
    Ok(remembered(&state, opened))
}

#[tauri::command(async)]
pub fn load_app_state(state: State<'_, AppStateStore>) -> Result<AppState> {
    Ok(state.load())
}

#[tauri::command(async)]
pub fn forget_recent_workspace(state: State<'_, AppStateStore>, path: String) -> Result<AppState> {
    state.forget(&path)
}

#[tauri::command(async)]
pub fn relocate_recent_workspace(
    state: State<'_, AppStateStore>,
    from: String,
    to: PathBuf,
) -> Result<AppState> {
    state.relocate(&from, &to)
}
