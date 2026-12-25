//! 앱 데이터 폴더의 `state.json`. 최근 워크스페이스를 이 기기에 기억한다.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};

use super::id::Id;
use super::manifest::read_manifest;
use super::open::{OpenedWorkspace, open_workspace};
use crate::error::{AppError, Result};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppState {
    /// 최근 것부터.
    pub recent_workspaces: Vec<RecentWorkspace>,
    pub last_workspace_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentWorkspace {
    pub id: Id,
    pub name: String,
    pub path: String,
    /// 읽을 때마다 다시 본다.
    #[serde(default)]
    pub missing: bool,
}

pub struct AppStateStore {
    path: PathBuf,
    lock: Mutex<()>,
}

impl AppStateStore {
    pub fn new(data_folder: &Path) -> Self {
        Self {
            path: data_folder.join("state.json"),
            lock: Mutex::new(()),
        }
    }

    /// 파일이 없거나 깨졌으면 기본값이다.
    fn read(&self) -> AppState {
        fs::read(&self.path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    pub fn load(&self) -> AppState {
        let _guard = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        refreshed(self.read())
    }

    /// 읽고 바꾸고 쓰는 동안 잠가서, 다른 요청이 바꾼 것을 덮어쓰지 않는다.
    fn change(&self, change: impl FnOnce(&mut AppState) -> Result<()>) -> Result<AppState> {
        let _guard = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        let mut state = self.read();
        change(&mut state)?;
        self.write(&state)?;
        Ok(refreshed(state))
    }

    /// 임시 파일에 쓰고 sync한 뒤 이름을 바꾼다. 도중에 꺼져도 반쯤 쓴 파일이 남지 않는다.
    fn write(&self, state: &AppState) -> Result<()> {
        let failed = |error: std::io::Error| AppError::write_failed(&self.path, error);
        let bytes = serde_json::to_vec_pretty(state)
            .map_err(|error| AppError::write_failed(&self.path, error))?;
        let folder = self.path.parent().unwrap_or(Path::new("."));
        fs::create_dir_all(folder).map_err(failed)?;
        let mut temporary = tempfile::NamedTempFile::new_in(folder).map_err(failed)?;
        temporary.write_all(&bytes).map_err(failed)?;
        temporary.as_file().sync_all().map_err(failed)?;
        temporary
            .persist(&self.path)
            .map_err(|error| failed(error.error))?;
        Ok(())
    }

    /// 연 워크스페이스를 최근 목록의 맨 앞에 두고 마지막으로 연 것으로 기억한다.
    pub fn record_opened(&self, opened: &OpenedWorkspace) -> Result<AppState> {
        self.change(|state| {
            state
                .recent_workspaces
                .retain(|recent| recent.path != opened.path);
            state.recent_workspaces.insert(
                0,
                RecentWorkspace {
                    id: opened.id.clone(),
                    name: opened.name.clone(),
                    path: opened.path.clone(),
                    missing: false,
                },
            );
            state.last_workspace_path = Some(opened.path.clone());
            Ok(())
        })
    }

    /// 목록에서만 뺀다. 폴더는 지우지 않는다.
    pub fn forget(&self, path: &str) -> Result<AppState> {
        self.change(|state| {
            state.recent_workspaces.retain(|recent| recent.path != path);
            if state.last_workspace_path.as_deref() == Some(path) {
                state.last_workspace_path = None;
            }
            Ok(())
        })
    }

    /// '폴더 찾기'. 고른 폴더의 워크스페이스 id가 같아야 잇는다.
    pub fn relocate(&self, from: &str, to: &Path) -> Result<AppState> {
        let OpenedWorkspace { path: to, id, .. } = open_workspace(to)?;
        self.change(|state| {
            let index = state
                .recent_workspaces
                .iter()
                .position(|recent| recent.path == from)
                .ok_or_else(|| AppError::FolderMissing(from.to_owned()))?;
            if state.recent_workspaces[index].id != id {
                return Err(AppError::DifferentWorkspace);
            }
            let mut moved = state.recent_workspaces.remove(index);
            moved.path.clone_from(&to);
            state.recent_workspaces.retain(|recent| recent.path != to);
            let index = index.min(state.recent_workspaces.len());
            state.recent_workspaces.insert(index, moved);
            if state.last_workspace_path.as_deref() == Some(from) {
                state.last_workspace_path = Some(to.clone());
            }
            Ok(())
        })
    }
}

/// 폴더가 있는지와, 있으면 지금 이름을 반영한다. 깨진 파일은 있는 것으로 보고 열 때 알린다.
fn refreshed(mut state: AppState) -> AppState {
    for recent in &mut state.recent_workspaces {
        let manifest = read_manifest(Path::new(&recent.path));
        recent.missing = matches!(
            manifest,
            Err(AppError::FolderMissing(_) | AppError::NotWorkspace(_))
        );
        if let Ok(manifest) = manifest {
            recent.name = manifest.name;
        }
    }
    state
}
