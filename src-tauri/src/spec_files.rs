//! 워크스페이스 폴더의 명세 파일을 읽고 저장한다. 명세의 내용은 모르고 `id`와 `formatVersion`만
//! 읽는다. 워크스페이스 안의 링크는 열지도 쓰지도 않는다.

pub mod commands;
mod disk;
mod fonts;
mod id;
mod refs;
mod scan;
#[cfg(any(debug_assertions, test))]
mod snapshot;
mod store;
#[cfg(test)]
mod tests;
mod trash;
mod watch;

pub use disk::{check_no_symlink, hash_of, parse_header, write_file};
#[cfg(any(debug_assertions, test))]
pub use fonts::FontFile;
#[cfg(test)]
pub use fonts::tests::sample_font;
pub use fonts::{FILE_SCHEME, FontList, font_content_type, list_fonts, read_font};
pub use id::{FolderName, Id, ScenarioKey};
pub use refs::{FileProblem, ProblemReason, ProjectEntry, SpecFile, SpecRef};
pub use scan::{Scan, WORKSPACE_FILE, scan};
#[cfg(any(debug_assertions, test))]
pub use snapshot::Snapshot;
pub use store::{Saved, SpecStore};
pub use trash::{Trash, move_to_trash};
pub use watch::{FolderWatcher, watch_folder};

/// 이 앱이 읽고 쓰는 가장 높은 형식 버전.
pub const FORMAT_VERSION: u64 = 1;
