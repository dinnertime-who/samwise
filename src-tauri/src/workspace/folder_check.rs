//! 고른 폴더가 워크스페이스인지, 그 안이나 바로 아래에 워크스페이스가 있는지 알아낸다.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::manifest::{WORKSPACE_FILE, read_manifest};
use super::open_request::folder_of;
use crate::error::{AppError, Result};

/// 이름은 읽지 못하면 비어 있다.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct FoundWorkspace {
    pub path: String,
    pub name: String,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FolderCheck {
    /// 고른 폴더가 워크스페이스다.
    Workspace {
        path: String,
    },
    /// 고른 폴더가 워크스페이스 안에 있다.
    Inside {
        path: String,
        workspaces: Vec<FoundWorkspace>,
    },
    /// 고른 폴더 바로 아래에 워크스페이스가 있다.
    Contains {
        path: String,
        workspaces: Vec<FoundWorkspace>,
    },
    Plain {
        path: String,
    },
}

/// 끌어다 놓은 워크스페이스 파일이면 그 파일이 든 폴더를 본다.
pub fn check_folder(path: &Path) -> Result<FolderCheck> {
    let root = path
        .canonicalize()
        .map_err(|_| AppError::FolderMissing(path.display().to_string()))?;
    let root = if root.is_dir() {
        root
    } else {
        folder_of(&root).ok_or_else(|| AppError::NotFolder(path.display().to_string()))?
    };
    let path = root.display().to_string();
    if is_workspace(&root) {
        return Ok(FolderCheck::Workspace { path });
    }
    if let Some(outer) = enclosing_workspace(&root) {
        let workspaces = vec![found(&outer)];
        return Ok(FolderCheck::Inside { path, workspaces });
    }
    let workspaces = workspaces_below(&root);
    Ok(if workspaces.is_empty() {
        FolderCheck::Plain { path }
    } else {
        FolderCheck::Contains { path, workspaces }
    })
}

/// 깨졌거나 링크인 파일도 있는 것으로 본다. 열 때 이유를 알리고, 덮어쓰지 않기 위해서다.
pub fn is_workspace(folder: &Path) -> bool {
    fs::symlink_metadata(folder.join(WORKSPACE_FILE)).is_ok()
}

/// `folder`를 포함해 위로 올라가며 처음 만나는 워크스페이스. 아직 없는 폴더도 물을 수 있다.
pub fn enclosing_workspace(folder: &Path) -> Option<PathBuf> {
    let folder = folder
        .ancestors()
        .find_map(|ancestor| ancestor.canonicalize().ok())?;
    folder
        .ancestors()
        .find(|ancestor| is_workspace(ancestor))
        .map(Path::to_path_buf)
}

/// 바로 아래만 본다. 링크와 숨은 폴더는 뺀다.
fn workspaces_below(folder: &Path) -> Vec<FoundWorkspace> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut below: Vec<_> = entries
        .flatten()
        .filter(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| entry.path())
        .filter(|path| is_workspace(path))
        .collect();
    below.sort();
    below.iter().map(|path| found(path)).collect()
}

fn found(root: &Path) -> FoundWorkspace {
    FoundWorkspace {
        path: root.display().to_string(),
        name: read_manifest(root).map_or_else(|_| String::new(), |manifest| manifest.name),
    }
}
