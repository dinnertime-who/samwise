//! 링크를 따라가지 않는 파일 읽기와, 임시 파일을 거치는 쓰기.

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde_json::Value;
use sha2::{Digest, Sha256};
use tempfile::NamedTempFile;

use super::{FORMAT_VERSION, Id, ProblemReason};
use crate::error::{AppError, Result};

/// `root` 아래 `relative`까지의 어느 칸도 링크가 아닌지 확인한다. 없는 칸은 통과한다.
pub fn check_no_symlink(root: &Path, relative: &Path) -> Result<()> {
    let mut path = root.to_path_buf();
    for component in relative.components() {
        path.push(component);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.is_symlink() => {
                return Err(AppError::Symlink(path.display().to_string()));
            }
            Ok(_) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(AppError::read_failed(&path, error)),
        }
    }
    Ok(())
}

pub fn hash_of(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

pub(super) struct DiskFile {
    pub bytes: Vec<u8>,
    pub modified_at: u64,
}

/// 파일이 없으면 `None`. 링크는 부르기 전에 `check_no_symlink`로 거른다.
pub(super) fn read_file(path: &Path) -> Result<Option<DiskFile>> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(AppError::read_failed(path, error)),
    };
    // 파이프 같은 것을 읽으면 끝나지 않는다.
    if !metadata.is_file() {
        return Err(AppError::read_failed(path, "일반 파일이 아닙니다"));
    }
    let bytes = fs::read(path).map_err(|error| AppError::read_failed(path, error))?;
    Ok(Some(DiskFile {
        bytes,
        modified_at: modified_at(&metadata),
    }))
}

fn modified_at(metadata: &fs::Metadata) -> u64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
        .unwrap_or_default()
}

/// 명세 글자에서 `id`를 읽는다. 형식 버전이 앱보다 높으면 id를 보지 않는다.
pub fn parse_header(bytes: &[u8]) -> std::result::Result<Id, ProblemReason> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| ProblemReason::InvalidJson)?;
    match value.get("formatVersion").and_then(Value::as_u64) {
        Some(version) if version > FORMAT_VERSION => return Err(ProblemReason::NewerFormat),
        Some(1..) => {}
        _ => return Err(ProblemReason::InvalidJson),
    }
    value
        .get("id")
        .and_then(Value::as_str)
        .and_then(Id::new)
        .ok_or(ProblemReason::InvalidId)
}

/// 덮어쓰기 직전에 지금 파일이 화면이 읽은 것과 같은지 확인한다. `expected`가 `None`이면 새 파일이다.
fn check_current(path: &Path, expected: Option<&str>) -> Result<()> {
    let display = || path.display().to_string();
    let Some(current) = read_file(path)? else {
        return match expected {
            Some(_) => Err(AppError::FileMissing(display())),
            None => Ok(()),
        };
    };
    if parse_header(&current.bytes) == Err(ProblemReason::NewerFormat) {
        return Err(AppError::NewerFormat(display()));
    }
    let hash = hash_of(&current.bytes);
    match expected {
        None => Err(AppError::FileExists(display())),
        Some(expected) if expected != hash => Err(AppError::FileChanged {
            path: display(),
            hash,
        }),
        Some(_) => Ok(()),
    }
}

/// 같은 폴더의 임시 파일에 쓰고 sync한 뒤 이름을 바꾼다. 실패하면 임시 파일이 남지 않는다.
/// 파일이 든 폴더는 있어야 한다. 새 파일의 바뀐 시각(ms)을 돌려준다.
pub fn write_file(
    root: &Path,
    relative: &Path,
    contents: &[u8],
    expected: Option<&str>,
) -> Result<u64> {
    let path = root.join(relative);
    check_no_symlink(root, relative)?;
    // 폴더째 없어진 파일은 임시 파일을 만들 수 없으므로 먼저 알린다.
    if expected.is_some() && !path.parent().is_some_and(Path::is_dir) {
        return Err(AppError::FileMissing(path.display().to_string()));
    }
    let temporary = write_temporary(&path, contents)?;
    check_no_symlink(root, relative)?;
    check_current(&path, expected)?;
    let persisted = match expected {
        Some(_) => temporary.persist(&path),
        None => temporary.persist_noclobber(&path),
    };
    let file = persisted.map_err(|error| {
        if error.error.kind() == ErrorKind::AlreadyExists {
            AppError::FileExists(path.display().to_string())
        } else {
            AppError::write_failed(&path, error.error)
        }
    })?;
    let metadata = file
        .metadata()
        .map_err(|error| AppError::write_failed(&path, error))?;
    Ok(modified_at(&metadata))
}

fn write_temporary(path: &Path, contents: &[u8]) -> Result<NamedTempFile> {
    let failed = |error: std::io::Error| AppError::write_failed(path, error);
    let folder: PathBuf = path.parent().map(Path::to_path_buf).unwrap_or_default();
    let mut builder = tempfile::Builder::new();
    builder.prefix(".").suffix(".tmp");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // umask가 적용되어 보통 파일과 같은 권한이 된다.
        builder.permissions(fs::Permissions::from_mode(0o666));
    }
    let mut temporary = builder.tempfile_in(folder).map_err(failed)?;
    temporary.write_all(contents).map_err(failed)?;
    if let Ok(existing) = fs::symlink_metadata(path) {
        temporary
            .as_file()
            .set_permissions(existing.permissions())
            .map_err(failed)?;
    }
    temporary.as_file().sync_all().map_err(failed)?;
    Ok(temporary)
}
