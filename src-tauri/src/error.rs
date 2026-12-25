use std::path::Path;

use serde::Serialize;
use serde::ser::{SerializeStruct, Serializer};

/// 워크스페이스 파일을 읽지 못한 이유.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum BrokenReason {
    InvalidId,
    Symlink,
    Unreadable,
    InvalidJson,
}

/// 화면으로 넘기는 오류. `code`로 종류를 구분하고 `message`를 보여준다.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("폴더를 찾지 못했습니다: {0}")]
    FolderMissing(String),
    #[error("폴더가 아닙니다: {0}")]
    NotFolder(String),
    #[error("워크스페이스가 아닙니다: {0}")]
    NotWorkspace(String),
    #[error("workspace.samwise를 열 수 없습니다")]
    WorkspaceBroken(BrokenReason),
    #[error("앱보다 새로운 형식입니다. 앱을 업데이트해 주세요: {0}")]
    NewerFormat(String),
    #[error("쓸 수 없는 폴더 이름입니다: {0:?}")]
    InvalidName(String),
    #[error("같은 이름의 폴더가 있습니다: {0}")]
    FolderExists(String),
    /// 이미 있는 워크스페이스의 경로. 그 폴더나 그 안에는 새로 만들지 않는다.
    #[error("이미 워크스페이스가 있습니다: {0}")]
    AlreadyWorkspace(String),
    #[error("다른 워크스페이스의 폴더입니다")]
    DifferentWorkspace,
    #[error("읽지 못했습니다: {0}")]
    ReadFailed(String),
    #[error("저장하지 못했습니다: {0}")]
    WriteFailed(String),
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    pub fn write_failed(path: &Path, error: impl std::fmt::Display) -> Self {
        Self::WriteFailed(format!("{}: {error}", path.display()))
    }

    fn code(&self) -> &'static str {
        match self {
            Self::FolderMissing(_) => "folderMissing",
            Self::NotFolder(_) => "notFolder",
            Self::NotWorkspace(_) => "notWorkspace",
            Self::WorkspaceBroken(_) => "workspaceBroken",
            Self::NewerFormat(_) => "newerFormat",
            Self::InvalidName(_) => "invalidName",
            Self::FolderExists(_) => "folderExists",
            Self::AlreadyWorkspace(_) => "alreadyWorkspace",
            Self::DifferentWorkspace => "differentWorkspace",
            Self::ReadFailed(_) => "readFailed",
            Self::WriteFailed(_) => "writeFailed",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let mut state = serializer.serialize_struct("AppError", 3)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        if let Self::WorkspaceBroken(reason) = self {
            state.serialize_field("reason", reason)?;
        }
        state.end()
    }
}
