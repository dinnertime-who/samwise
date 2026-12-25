//! 워크스페이스 파일(`workspace.samwise`)을 읽고 새로 쓴다. 링크는 열지 않는다.

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::Path;

use serde::Serialize;
use serde_json::Value;

use super::id::Id;
use crate::error::{AppError, BrokenReason, Result};

/// 형식 버전, id, 이름을 담은 JSON. 이 파일이 있는 폴더가 워크스페이스다.
pub const WORKSPACE_FILE: &str = "workspace.samwise";
pub const WORKSPACE_EXTENSION: &str = "samwise";

/// 이 앱이 읽고 쓰는 가장 높은 형식 버전. 1~3의 파일은 모두 같은 모양이다.
const FORMAT_VERSION: u64 = 3;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    format_version: u64,
    pub id: Id,
    /// 적혀 있지 않으면 비어 있다.
    pub name: String,
}

impl Manifest {
    pub fn new(name: &str) -> Result<Self> {
        Ok(Self {
            format_version: FORMAT_VERSION,
            id: Id::random()?,
            name: name.to_owned(),
        })
    }
}

pub fn read_manifest(root: &Path) -> Result<Manifest> {
    let broken = |reason| AppError::WorkspaceBroken(reason);
    if !root.is_dir() {
        return Err(AppError::FolderMissing(root.display().to_string()));
    }
    let path = root.join(WORKSPACE_FILE);
    let metadata = fs::symlink_metadata(&path).map_err(|error| match error.kind() {
        ErrorKind::NotFound => AppError::NotWorkspace(root.display().to_string()),
        _ => broken(BrokenReason::Unreadable),
    })?;
    if metadata.is_symlink() {
        return Err(broken(BrokenReason::Symlink));
    }
    // 파이프 같은 것을 읽으면 끝나지 않는다.
    if !metadata.is_file() {
        return Err(broken(BrokenReason::Unreadable));
    }
    let text = fs::read_to_string(&path).map_err(|_| broken(BrokenReason::Unreadable))?;
    parse(&text, &path)
}

/// 형식 버전이 앱보다 높으면 나머지를 보지 않는다.
fn parse(text: &str, path: &Path) -> Result<Manifest> {
    let broken = |reason| AppError::WorkspaceBroken(reason);
    let value: Value = serde_json::from_str(text).map_err(|_| broken(BrokenReason::InvalidJson))?;
    let format_version = match value.get("formatVersion").and_then(Value::as_u64) {
        Some(version) if version > FORMAT_VERSION => {
            return Err(AppError::NewerFormat(path.display().to_string()));
        }
        Some(version @ 1..) => version,
        _ => return Err(broken(BrokenReason::InvalidJson)),
    };
    let text_of = |key| value.get(key).and_then(Value::as_str);
    Ok(Manifest {
        format_version,
        id: text_of("id")
            .and_then(Id::new)
            .ok_or_else(|| broken(BrokenReason::InvalidId))?,
        name: text_of("name").unwrap_or_default().to_owned(),
    })
}

/// 임시 파일에 쓰고 sync한 뒤 이름을 바꿔, 반쯤 쓴 파일이 남지 않는다. 이미 있으면 덮어쓰지 않는다.
pub fn write_new_manifest(root: &Path, manifest: &Manifest) -> Result<()> {
    let path = root.join(WORKSPACE_FILE);
    let failed = |error: std::io::Error| AppError::write_failed(&path, error);
    let text = serde_json::to_string_pretty(manifest)
        .map_err(|error| AppError::write_failed(&path, error))?;
    let mut builder = tempfile::Builder::new();
    builder.prefix(".").suffix(".tmp");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // umask가 적용되어 보통 파일과 같은 권한이 된다.
        builder.permissions(fs::Permissions::from_mode(0o666));
    }
    let mut temporary = builder.tempfile_in(root).map_err(failed)?;
    writeln!(temporary, "{text}").map_err(failed)?;
    temporary.as_file().sync_all().map_err(failed)?;
    temporary.persist_noclobber(&path).map_err(|error| {
        if error.error.kind() == ErrorKind::AlreadyExists {
            AppError::AlreadyWorkspace(root.display().to_string())
        } else {
            failed(error.error)
        }
    })?;
    Ok(())
}
