//! 폴더 고르기 창을 열 자리와 새 워크스페이스를 만들 기본 위치.

use std::path::{Path, PathBuf};

use super::app_state::RecentWorkspace;
use super::folder_check::enclosing_workspace;

/// 최근 워크스페이스가 없을 때 홈 폴더 아래에 두는 폴더. 만들 때 없으면 함께 만든다.
const DEFAULT_FOLDER: &str = "Samwise";

/// 가장 최근 워크스페이스의 옆. 없으면 `~/Samwise`다. 워크스페이스 안은 고르지 않는다.
pub fn default_parent(recent: &[RecentWorkspace], home: &Path) -> PathBuf {
    recent
        .iter()
        .filter(|recent| !recent.missing)
        .filter_map(|recent| Path::new(&recent.path).parent())
        .find(|parent| enclosing_workspace(parent).is_none())
        .map_or_else(|| home.join(DEFAULT_FOLDER), Path::to_path_buf)
}

/// 고르기 창은 없는 폴더에서 열 수 없어, 위로 올라가며 처음 있는 폴더를 준다.
pub fn nearest_folder(path: &Path) -> Option<&Path> {
    path.ancestors().find(|ancestor| ancestor.is_dir())
}
