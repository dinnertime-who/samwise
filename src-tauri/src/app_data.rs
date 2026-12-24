//! 앱 데이터 폴더의 파일 쓰기.

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::Path;

use crate::error::{AppError, Result};

/// 같은 폴더의 임시 파일에 쓰고 sync한 뒤 이름을 바꾼다. 도중에 꺼져도 반쯤 쓴 파일이 남지 않는다.
pub fn write_atomically(path: &Path, bytes: &[u8]) -> Result<()> {
    let failed = |error: std::io::Error| AppError::write_failed(path, error);
    let folder = path
        .parent()
        .ok_or_else(|| failed(std::io::Error::new(ErrorKind::NotFound, "폴더가 없습니다")))?;
    fs::create_dir_all(folder).map_err(failed)?;
    let mut temporary = tempfile::NamedTempFile::new_in(folder).map_err(failed)?;
    temporary.write_all(bytes).map_err(failed)?;
    temporary.as_file().sync_all().map_err(failed)?;
    temporary
        .persist(path)
        .map_err(|error| failed(error.error))?;
    Ok(())
}
