//! 앱 밖에서 워크스페이스 파일을 두 번 눌러 온 열기 요청. 화면이 준비되면 가져간다.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use crate::spec_files::WORKSPACE_EXTENSION;

/// 마지막 요청만 남긴다. 창이 하나라 하나만 열 수 있다.
#[derive(Default)]
pub struct OpenRequests(Mutex<Option<PathBuf>>);

impl OpenRequests {
    /// 워크스페이스 파일이 없으면 거짓이고 앞의 요청을 그대로 둔다.
    pub fn push(&self, files: impl IntoIterator<Item = PathBuf>) -> bool {
        let Some(folder) = files.into_iter().filter_map(|file| folder_of(&file)).last() else {
            return false;
        };
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(folder);
        true
    }

    pub fn take(&self) -> Option<PathBuf> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).take()
    }
}

/// 워크스페이스 파일이 든 폴더. 다른 파일이면 없다.
pub fn folder_of(file: &Path) -> Option<PathBuf> {
    if !file.extension()?.eq_ignore_ascii_case(WORKSPACE_EXTENSION) {
        return None;
    }
    let folder = std::path::absolute(file).ok()?.parent()?.to_path_buf();
    // 연 워크스페이스의 경로와 견줄 수 있게 링크를 푼다. 없는 폴더는 여는 쪽이 알린다.
    Some(folder.canonicalize().unwrap_or(folder))
}
