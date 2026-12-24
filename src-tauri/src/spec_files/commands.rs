use std::process::Command;
use std::sync::Arc;

use tauri::State;

use super::{FontList, Id, Saved, SpecFile, SpecRef, SpecStore};
use crate::error::{AppError, Result};

type Store<'a> = State<'a, Arc<SpecStore>>;

#[tauri::command(async)]
pub fn read_spec(store: Store<'_>, r#ref: SpecRef) -> Result<SpecFile> {
    store.locked()?.read(&r#ref)
}

#[tauri::command(async)]
pub fn save_spec(
    store: Store<'_>,
    r#ref: SpecRef,
    text: String,
    expected_hash: Option<String>,
) -> Result<Saved> {
    store
        .locked()?
        .save(&r#ref, &text, expected_hash.as_deref())
}

#[tauri::command(async)]
pub fn move_component(
    store: Store<'_>,
    id: Id,
    from: Option<Id>,
    to: Option<Id>,
    expected_hash: String,
) -> Result<SpecFile> {
    store
        .locked()?
        .move_component(&id, from.as_ref(), to.as_ref(), &expected_hash)
}

#[tauri::command(async)]
pub fn trash_spec(store: Store<'_>, r#ref: SpecRef, expected_hash: String) -> Result<()> {
    store.locked()?.trash_spec(&r#ref, &expected_hash)
}

#[tauri::command(async)]
pub fn reveal_spec(store: Store<'_>, r#ref: SpecRef) -> Result<()> {
    let path = {
        let locked = store.locked()?;
        locked.root().join(locked.relative_path(&r#ref)?)
    };
    reveal(&path)
}

#[tauri::command(async)]
pub fn list_fonts(store: Store<'_>) -> Result<FontList> {
    let root = store.locked()?.root().to_path_buf();
    Ok(super::list_fonts(&root))
}

/// Finder에서 항목을 선택해 보여준다.
pub fn reveal(path: &std::path::Path) -> Result<()> {
    if !cfg!(target_os = "macos") {
        return Err(AppError::Unsupported);
    }
    let status = Command::new("/usr/bin/open")
        .arg("-R")
        .arg(path)
        .status()
        .map_err(|error| AppError::read_failed(path, error))?;
    if status.success() {
        Ok(())
    } else {
        Err(AppError::FileMissing(path.display().to_string()))
    }
}
