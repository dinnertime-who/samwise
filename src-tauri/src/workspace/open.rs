//! 워크스페이스 열기와 만들기.

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use serde::Serialize;

use super::folder_check::enclosing_workspace;
use super::id::Id;
use super::manifest::{Manifest, read_manifest, write_new_manifest};
use crate::error::{AppError, Result};

#[derive(Debug, Serialize)]
pub struct OpenedWorkspace {
    /// 링크를 푼 경로.
    pub path: String,
    pub name: String,
    #[serde(skip)]
    pub id: Id,
}

pub fn open_workspace(path: &Path) -> Result<OpenedWorkspace> {
    let root = path
        .canonicalize()
        .map_err(|_| AppError::FolderMissing(path.display().to_string()))?;
    let Manifest { id, name, .. } = read_manifest(&root)?;
    Ok(OpenedWorkspace {
        path: root.display().to_string(),
        name,
        id,
    })
}

/// 상위 폴더 바로 아래 한 칸만 가리키는 이름인지 확인한다.
fn check_folder_name(name: &str) -> Result<()> {
    let valid = !name.is_empty()
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0']);
    if valid {
        Ok(())
    } else {
        Err(AppError::InvalidName(name.to_owned()))
    }
}

/// 워크스페이스 안에 또 만들지 않는다. 바깥 것을 열어야 할 사람이 하나 더 만들지 않게 한다.
fn refuse_nested(folder: &Path) -> Result<()> {
    match enclosing_workspace(folder) {
        Some(root) => Err(AppError::AlreadyWorkspace(root.display().to_string())),
        None => Ok(()),
    }
}

fn create_new_folder(path: &Path) -> Result<()> {
    fs::create_dir(path).map_err(|error| {
        if error.kind() == ErrorKind::AlreadyExists {
            AppError::FolderExists(path.display().to_string())
        } else {
            AppError::write_failed(path, error)
        }
    })
}

/// `parent`에 워크스페이스 이름의 폴더를 만든다. 실패하면 방금 만든 폴더를 남기지 않는다.
pub fn create_workspace(parent: &Path, name: &str) -> Result<OpenedWorkspace> {
    check_folder_name(name)?;
    let root = parent.join(name);
    refuse_nested(&root)?;
    // 기본 위치인 `~/Samwise`는 처음에는 없다.
    let made_parent = !parent.is_dir();
    if made_parent {
        create_new_folder(parent)?;
    }
    let made = create_new_folder(&root).and_then(|()| {
        // 비어 있을 때만 지워진다. 지우지 못해도 처음 오류를 알린다.
        create_workspace_here(&root, name).inspect_err(|_| drop(fs::remove_dir(&root)))
    });
    if made.is_err() && made_parent {
        let _ = fs::remove_dir(parent);
    }
    made
}

/// 고른 폴더를 그대로 워크스페이스로 만든다.
pub fn create_workspace_here(path: &Path, name: &str) -> Result<OpenedWorkspace> {
    if !path.is_dir() {
        return Err(AppError::FolderMissing(path.display().to_string()));
    }
    refuse_nested(path)?;
    write_new_manifest(path, &Manifest::new(name)?)?;
    open_workspace(path)
}
