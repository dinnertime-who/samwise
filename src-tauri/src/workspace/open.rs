//! 워크스페이스 열기와 만들기.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::folder_check::enclosing_workspace;
use crate::error::{AppError, Result};
use crate::spec_files::{
    FORMAT_VERSION, FileProblem, FolderName, Id, ProjectEntry, Scan, SpecFile, SpecStore,
    WORKSPACE_FILE, check_no_symlink, write_file,
};

#[derive(Debug, Serialize)]
pub struct OpenedWorkspace {
    pub path: String,
    #[serde(skip)]
    pub id: Id,
    pub workspace: SpecFile,
    pub projects: Vec<ProjectEntry>,
    pub files: Vec<SpecFile>,
    pub problems: Vec<FileProblem>,
}

impl OpenedWorkspace {
    pub fn new(root: &Path, scan: Scan) -> Self {
        Self {
            path: root.display().to_string(),
            id: scan.workspace_id,
            workspace: scan.workspace,
            projects: scan.projects,
            files: scan.files,
            problems: scan.problems,
        }
    }
}

pub fn open_workspace(store: &SpecStore, path: &Path) -> Result<OpenedWorkspace> {
    let (root, scan) = store.open(path)?;
    Ok(OpenedWorkspace::new(&root, scan))
}

pub fn reload_workspace(store: &SpecStore) -> Result<OpenedWorkspace> {
    let mut locked = store.locked()?;
    let scan = locked.rescan()?;
    Ok(OpenedWorkspace::new(locked.root(), scan))
}

/// 첫 프로젝트의 이름과 폴더.
pub struct FirstProject<'a> {
    pub name: &'a str,
    pub folder: &'a str,
}

/// 워크스페이스 안에 또 만들지 않는다. 바깥 것을 열어야 할 사람이 하나 더 만들지 않게 한다.
fn refuse_nested(folder: &Path) -> Result<()> {
    match enclosing_workspace(folder) {
        Some(root) => Err(AppError::AlreadyWorkspace(root.display().to_string())),
        None => Ok(()),
    }
}

/// `parent`에 워크스페이스 이름의 폴더를 만든다. 실패하면 그 폴더를 남기지 않는다.
pub fn create_workspace(
    store: &SpecStore,
    parent: &Path,
    name: &str,
    project: &FirstProject<'_>,
) -> Result<OpenedWorkspace> {
    let folder = FolderName::new(name)?;
    FolderName::new(project.folder)?;
    let root = parent.join(folder.as_str());
    refuse_nested(&root)?;
    // 기본 위치인 `~/Samwise`는 처음에는 없다.
    let made_parent = !parent.is_dir();
    if made_parent {
        create_new_folder(parent)?;
    }
    create_new_folder(&root)
        .and_then(|()| {
            fill_workspace(&root, name, project)
                .and_then(|()| open_workspace(store, &root))
                .inspect_err(|_| {
                    // 방금 만든 폴더라 지워도 된다. 지우지 못해도 처음 오류를 알린다.
                    let _ = fs::remove_dir_all(&root);
                })
        })
        .inspect_err(|_| {
            if made_parent {
                // 비어 있을 때만 지워진다.
                let _ = fs::remove_dir(parent);
            }
        })
}

/// 고른 폴더를 그대로 워크스페이스로 만든다.
pub fn create_workspace_here(
    store: &SpecStore,
    path: &Path,
    name: &str,
    project: &FirstProject<'_>,
) -> Result<OpenedWorkspace> {
    if !path.is_dir() {
        return Err(AppError::FolderMissing(path.display().to_string()));
    }
    refuse_nested(path)?;
    fill_workspace(path, name, project)?;
    open_workspace(store, path)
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

fn create_folder_if_missing(root: &Path, relative: &str) -> Result<()> {
    check_no_symlink(root, Path::new(relative))?;
    let path = root.join(relative);
    fs::create_dir_all(&path).map_err(|error| AppError::write_failed(&path, error))
}

/// `workspace.samwise`을 마지막에 써서, 만들다 만 폴더는 워크스페이스로 열리지 않게 한다.
fn fill_workspace(root: &Path, name: &str, project: &FirstProject<'_>) -> Result<()> {
    let folder = FolderName::new(project.folder)?;
    for directory in ["components", "fonts", "projects"] {
        create_folder_if_missing(root, directory)?;
    }
    let text = manifest_text(&Id::random()?, project.name)?;
    create_project_folder(root, &folder, &text)?;
    let manifest = manifest_text(&Id::random()?, name)?;
    write_file(root, Path::new(WORKSPACE_FILE), manifest.as_bytes(), None)
        .map(|_| ())
        .inspect_err(|_| {
            // 고른 폴더에 다시 만들 수 있게 방금 만든 프로젝트 폴더를 지운다.
            let _ = fs::remove_dir_all(root.join("projects").join(folder.as_str()));
        })
}

/// 새 프로젝트 폴더를 만들고 `project.json`을 쓴다. 실패하면 만든 것을 지운다.
pub(super) fn create_project_folder(root: &Path, folder: &FolderName, text: &str) -> Result<()> {
    let relative: PathBuf = ["projects", folder.as_str()].iter().collect();
    check_no_symlink(root, &relative)?;
    let path = root.join(&relative);
    create_new_folder(&path)?;
    let filled = ["components", "pages", "roles", "scenarios"]
        .iter()
        .try_for_each(|kind| create_new_folder(&path.join(kind)))
        .and_then(|()| {
            let file = relative.join("project.json");
            write_file(root, &file, text.as_bytes(), None).map(|_| ())
        });
    filled.inspect_err(|_| {
        // 방금 만든 폴더라 지워도 된다. 지우지 못해도 처음 오류를 알린다.
        let _ = fs::remove_dir_all(&path);
    })
}

/// `workspace.samwise`과 `project.json`의 처음 내용.
fn manifest_text(id: &Id, name: &str) -> Result<String> {
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct Manifest<'a> {
        format_version: u64,
        id: &'a Id,
        name: &'a str,
    }
    let manifest = Manifest {
        format_version: FORMAT_VERSION,
        id,
        name,
    };
    let text = serde_json::to_string_pretty(&manifest)
        .map_err(|error| AppError::WriteFailed(error.to_string()))?;
    Ok(text + "\n")
}
