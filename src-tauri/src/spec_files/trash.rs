use std::path::Path;

use crate::error::Result;

/// 파일이나 폴더를 휴지통으로 옮기는 함수. 테스트에서 바꿔 끼운다.
pub type Trash = fn(&Path) -> Result<()>;

#[cfg(target_os = "macos")]
pub fn move_to_trash(path: &Path) -> Result<()> {
    use objc2_foundation::{NSFileManager, NSString, NSURL};

    use crate::error::AppError;

    let failed = |reason: String| AppError::TrashFailed(format!("{}: {reason}", path.display()));
    let text = path
        .to_str()
        .ok_or_else(|| failed("경로를 읽을 수 없습니다".into()))?;
    let url = NSURL::fileURLWithPath(&NSString::from_str(text));
    NSFileManager::defaultManager()
        .trashItemAtURL_resultingItemURL_error(&url, None)
        .map_err(|error| failed(error.localizedDescription().to_string()))
}

#[cfg(not(target_os = "macos"))]
pub fn move_to_trash(_path: &Path) -> Result<()> {
    Err(crate::error::AppError::Unsupported)
}
