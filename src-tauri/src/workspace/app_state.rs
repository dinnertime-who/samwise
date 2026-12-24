//! 앱 데이터 폴더의 `state.json`. 최근 워크스페이스와 화면의 선택을 이 기기에 기억한다.

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};

use super::open::OpenedWorkspace;
use crate::error::{AppError, Result};
use crate::spec_files::{Id, scan};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppState {
    /// 최근 것부터.
    pub recent_workspaces: Vec<RecentWorkspace>,
    pub last_workspace_path: Option<String>,
    pub component_list: ComponentList,
    pub onboarding: Onboarding,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentWorkspace {
    pub id: Id,
    pub name: String,
    pub path: String,
    pub project_count: usize,
    /// 읽을 때마다 다시 본다.
    #[serde(default)]
    pub missing: bool,
    pub last_project_id: Option<Id>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ComponentList {
    pub scope: Scope,
    pub sort: Sort,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Scope {
    #[default]
    All,
    Workspace,
    Project,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Sort {
    #[default]
    Category,
    Name,
    Modified,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Onboarding {
    pub tour: Tour,
    pub checklist: Checklist,
    pub done: Vec<String>,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Tour {
    #[default]
    New,
    Done,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Checklist {
    #[default]
    Open,
    Hidden,
}

/// 화면이 바꿀 수 있는 값. 보낸 것만 바뀐다.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStatePatch {
    pub component_list: Option<ComponentList>,
    pub onboarding: Option<Onboarding>,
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
        let mut state = self.read();
        for recent in &mut state.recent_workspaces {
            refresh(recent);
        }
        state
    }

    /// 읽고 바꾸고 쓰는 동안 잠가서, 다른 값을 바꾸는 요청끼리 덮어쓰지 않는다.
    fn change(&self, change: impl FnOnce(&mut AppState) -> Result<()>) -> Result<AppState> {
        let _guard = self.lock.lock().unwrap_or_else(PoisonError::into_inner);
        let mut state = self.read();
        change(&mut state)?;
        self.write(&state)?;
        for recent in &mut state.recent_workspaces {
            refresh(recent);
        }
        Ok(state)
    }

    fn write(&self, state: &AppState) -> Result<()> {
        let failed = |error: std::io::Error| AppError::write_failed(&self.path, error);
        let folder = self
            .path
            .parent()
            .ok_or_else(|| failed(std::io::Error::new(ErrorKind::NotFound, "폴더가 없습니다")))?;
        fs::create_dir_all(folder).map_err(failed)?;
        let bytes = serde_json::to_vec_pretty(state)
            .map_err(|error| AppError::write_failed(&self.path, error))?;
        let mut temporary = tempfile::NamedTempFile::new_in(folder).map_err(failed)?;
        temporary.write_all(&bytes).map_err(failed)?;
        temporary.as_file().sync_all().map_err(failed)?;
        temporary
            .persist(&self.path)
            .map_err(|error| failed(error.error))?;
        Ok(())
    }

    pub fn update(&self, patch: AppStatePatch) -> Result<AppState> {
        self.change(|state| {
            if let Some(component_list) = patch.component_list {
                state.component_list = component_list;
            }
            if let Some(onboarding) = patch.onboarding {
                state.onboarding = onboarding;
            }
            Ok(())
        })
    }

    /// 연 워크스페이스를 최근 목록의 맨 앞에 두고 마지막으로 연 것으로 기억한다.
    pub fn record_opened(&self, opened: &OpenedWorkspace) -> Result<AppState> {
        self.change(|state| {
            let last_project_id = state
                .recent_workspaces
                .iter()
                .find(|recent| recent.path == opened.path && recent.id == opened.id)
                .and_then(|recent| recent.last_project_id.clone());
            state
                .recent_workspaces
                .retain(|recent| recent.path != opened.path);
            state.recent_workspaces.insert(
                0,
                RecentWorkspace {
                    id: opened.id.clone(),
                    name: name_in(&opened.workspace.text).unwrap_or_default(),
                    path: opened.path.clone(),
                    project_count: opened.projects.len(),
                    missing: false,
                    last_project_id,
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
        let to = to
            .canonicalize()
            .map_err(|_| AppError::FolderMissing(to.display().to_string()))?;
        let found = scan(&to)?.workspace_id;
        let to = to.display().to_string();
        self.change(|state| {
            let index = state
                .recent_workspaces
                .iter()
                .position(|recent| recent.path == from)
                .ok_or_else(|| AppError::FolderMissing(from.to_owned()))?;
            if state.recent_workspaces[index].id != found {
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

    /// `path`의 워크스페이스에서 마지막으로 연 프로젝트.
    pub fn remember_project(&self, path: &str, project_id: Id) -> Result<AppState> {
        self.change(|state| {
            if let Some(recent) = state
                .recent_workspaces
                .iter_mut()
                .find(|recent| recent.path == path)
            {
                recent.last_project_id = Some(project_id);
            }
            Ok(())
        })
    }
}

/// 폴더가 있는지와, 있으면 지금 이름을 반영한다.
fn refresh(recent: &mut RecentWorkspace) {
    let manifest = Path::new(&recent.path).join(crate::spec_files::WORKSPACE_FILE);
    recent.missing = !manifest.is_file();
    let is_link = fs::symlink_metadata(&manifest).is_ok_and(|metadata| metadata.is_symlink());
    if !recent.missing
        && !is_link
        && let Some(name) = fs::read_to_string(&manifest)
            .ok()
            .and_then(|text| name_in(&text))
    {
        recent.name = name;
    }
}

fn name_in(text: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(text).ok()?;
    Some(value.get("name")?.as_str()?.to_owned())
}
