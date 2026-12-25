//! 검수 한 번이 쓸 명세와 글꼴을 한 번에 읽는다.

use std::path::{Path, PathBuf};

use super::fonts::{FontFile, copy_fonts};
use super::scan::scan;
use super::store::Locked;
use super::{FileProblem, Id, ProjectEntry, SpecFile};
use crate::error::Result;

pub struct Snapshot {
    pub workspace_id: Id,
    /// `workspace.samwise`을 포함해 열 수 있는 파일 전부.
    pub files: Vec<SpecFile>,
    pub problems: Vec<FileProblem>,
    /// `projects/` 아래의 폴더. `problems`의 경로가 어느 프로젝트의 것인지 안다.
    pub projects: Vec<ProjectEntry>,
    /// 글꼴과, `font_folder`에 복사한 파일의 경로.
    pub fonts: Vec<(FontFile, PathBuf)>,
}

impl Locked<'_> {
    /// 잠금을 잡은 동안 읽으므로 앱의 저장, 옮기기, 지우기가 중간에 끼지 않는다. 화면이 아직
    /// 모르는 바깥 변경을 삼키지 않도록 `rescan`은 쓰지 않는다.
    pub fn snapshot(&self, font_folder: &Path) -> Result<Snapshot> {
        let scan = scan(self.root())?;
        let mut files = vec![scan.workspace];
        files.extend(scan.files);
        Ok(Snapshot {
            workspace_id: scan.workspace_id,
            files,
            problems: scan.problems,
            projects: scan.projects,
            fonts: copy_fonts(self.root(), font_folder)?,
        })
    }
}
