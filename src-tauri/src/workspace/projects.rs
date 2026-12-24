//! 프로젝트 만들기, 새 id 만들기, 지우기.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::value::RawValue;

use super::open::{OpenedWorkspace, create_project_folder};
use crate::error::{AppError, Result};
use crate::spec_files::{
    FolderName, Id, Locked, ProblemReason, SpecStore, check_no_symlink, hash_of, parse_header,
    scan, write_file,
};

/// `text`는 화면이 만든 `project.json`의 내용이다.
pub fn create_project(store: &SpecStore, folder: &str, text: &str) -> Result<OpenedWorkspace> {
    let folder = FolderName::new(folder)?;
    let id = parse_header(text.as_bytes()).map_err(|reason| match reason {
        ProblemReason::NewerFormat => AppError::NewerFormat("저장할 내용".into()),
        reason => AppError::InvalidSpec(reason),
    })?;
    let mut locked = store.locked()?;
    // 거절할 때 화면이 아직 모르는 바깥 변경을 삼키지 않도록, 확인에는 `rescan`을 쓰지 않는다.
    let current = scan(locked.root())?;
    if current
        .projects
        .iter()
        .any(|project| project.id.as_ref() == Some(&id))
    {
        return Err(AppError::DuplicateId(id.as_str().to_owned()));
    }
    check_no_symlink(locked.root(), Path::new("projects"))?;
    let projects = locked.root().join("projects");
    fs::create_dir_all(&projects).map_err(|error| AppError::write_failed(&projects, error))?;
    create_project_folder(locked.root(), &folder, text)?;
    let scan = locked.rescan()?;
    Ok(OpenedWorkspace::new(locked.root(), scan))
}

/// 고른 폴더의 `project.json`에서 id 값만 바꾼다.
pub fn reset_project_id(store: &SpecStore, folder: &str) -> Result<OpenedWorkspace> {
    let folder = FolderName::new(folder)?;
    let mut locked = store.locked()?;
    let relative: PathBuf = ["projects", folder.as_str(), "project.json"]
        .iter()
        .collect();
    check_no_symlink(locked.root(), &relative)?;
    let path = locked.root().join(&relative);
    let display = path.display().to_string();
    if !path.is_file() {
        return Err(AppError::FileMissing(display));
    }
    let text = fs::read_to_string(&path).map_err(|error| AppError::read_failed(&path, error))?;
    let hash = hash_of(text.as_bytes());
    let replaced = replace_id(&text, &Id::random()?).map_err(|reason| match reason {
        ProblemReason::NewerFormat => AppError::NewerFormat(display.clone()),
        reason => AppError::FileInvalid {
            path: display.clone(),
            reason,
            hash: hash.clone(),
        },
    })?;
    write_file(locked.root(), &relative, replaced.as_bytes(), Some(&hash))?;
    let scan = locked.rescan()?;
    Ok(OpenedWorkspace::new(locked.root(), scan))
}

/// 글자를 다시 만들지 않고 id 값의 자리만 바꿔, 나머지 내용과 키 순서가 그대로 남는다.
fn replace_id(text: &str, id: &Id) -> std::result::Result<String, ProblemReason> {
    #[derive(Deserialize)]
    struct IdSlot<'a> {
        #[serde(borrow)]
        id: &'a RawValue,
    }
    parse_header(text.as_bytes())?;
    let slot: IdSlot<'_> = serde_json::from_str(text).map_err(|_| ProblemReason::InvalidJson)?;
    let old = slot.id.get();
    // `old`는 `text`를 빌린 조각이라 주소 차이가 곧 위치다.
    let start = old.as_ptr() as usize - text.as_ptr() as usize;
    let mut replaced = text.to_owned();
    replaced.replace_range(start..start + old.len(), &format!("\"{}\"", id.as_str()));
    Ok(replaced)
}

/// 지울 수 있는 프로젝트의 폴더. 워크스페이스 기준이다. 마지막 프로젝트는 지우지 않는다.
pub(super) fn trashable_folder(locked: &Locked<'_>, project_id: &Id) -> Result<PathBuf> {
    let current = scan(locked.root())?;
    let openable = current.openable_projects();
    let folder = openable
        .get(project_id)
        .ok_or_else(|| AppError::FileMissing(format!("프로젝트 {}", project_id.as_str())))?;
    if openable.len() <= 1 {
        return Err(AppError::LastProject);
    }
    let relative: PathBuf = ["projects", folder.as_str()].iter().collect();
    check_no_symlink(locked.root(), &relative)?;
    Ok(relative)
}

/// `trashable_folder`가 돌려준 폴더를 휴지통으로 옮긴다.
pub(super) fn trash_folder(locked: &mut Locked<'_>, folder: &Path) -> Result<OpenedWorkspace> {
    locked.trash(&locked.root().join(folder))?;
    let scan = locked.rescan()?;
    Ok(OpenedWorkspace::new(locked.root(), scan))
}
