use std::path::Path;

use serde::ser::{Serialize, SerializeStruct, Serializer};

use crate::secrets::{StoreError, Unavailable};
use crate::spec_files::ProblemReason;

/// 화면으로 넘기는 오류. `code`로 종류를 구분하고 `message`를 보여준다.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("검수기를 시작하지 못했습니다: {0}")]
    InspectorStart(String),
    #[error("검수기가 도중에 꺼졌습니다")]
    InspectorStopped,
    #[error("검수기의 메시지를 읽지 못했습니다: {0}")]
    InspectorMessage(#[from] serde_json::Error),
    #[error("이미 검수 중입니다")]
    InspectorBusy,
    #[error("테스트 계정의 비밀번호가 없습니다")]
    PasswordMissing,
    #[error("비밀번호를 등록한 출처가 검수 주소와 다릅니다")]
    PasswordOriginMismatch,
    #[error("http나 https 주소가 아닙니다")]
    InvalidAddress,
    #[error("보안 저장소를 열 수 없습니다: {0}")]
    SecretStore(#[from] StoreError),
    #[error("검수 중에는 지울 수 없습니다")]
    DeleteWhileInspecting,
    #[error("이미 Chromium을 받고 있습니다")]
    BrowserDownloadBusy,
    #[error("Chromium을 받지 못했습니다: {0}")]
    BrowserDownload(String),
    #[error("폴더를 찾지 못했습니다: {0}")]
    FolderMissing(String),
    #[error("폴더가 아닙니다: {0}")]
    NotFolder(String),
    #[error("워크스페이스가 아닙니다: {0}")]
    NotWorkspace(String),
    #[error("workspace.samwise을 열 수 없습니다")]
    WorkspaceBroken(ProblemReason),
    #[error("앱보다 새로운 형식입니다. 앱을 업데이트해 주세요: {0}")]
    NewerFormat(String),
    #[error("연 워크스페이스가 없습니다")]
    NoWorkspace,
    #[error("쓸 수 없는 폴더 이름입니다: {0:?}")]
    InvalidName(String),
    #[error("저장할 내용이 올바르지 않습니다")]
    InvalidSpec(ProblemReason),
    /// `hash`는 `FileChanged`와 같다.
    #[error("파일을 열 수 없습니다: {path}")]
    FileInvalid {
        path: String,
        reason: ProblemReason,
        hash: String,
    },
    #[error("링크는 열거나 쓰지 않습니다: {0}")]
    Symlink(String),
    /// `hash`는 지금 디스크에 있는 내용의 해시다. 이 값으로 다시 저장하면 덮어쓴다.
    #[error("파일이 앱 밖에서 바뀌었습니다: {path}")]
    FileChanged { path: String, hash: String },
    #[error("파일이 없습니다: {0}")]
    FileMissing(String),
    #[error("같은 이름의 파일이 있습니다: {0}")]
    FileExists(String),
    #[error("같은 이름의 폴더가 있습니다: {0}")]
    FolderExists(String),
    /// 이미 있는 워크스페이스의 경로. 그 폴더나 그 안에는 새로 만들지 않는다.
    #[error("이미 워크스페이스가 있습니다: {0}")]
    AlreadyWorkspace(String),
    #[error("같은 id가 이미 있습니다: {0}")]
    DuplicateId(String),
    #[error("마지막 프로젝트는 지울 수 없습니다")]
    LastProject,
    #[error("다른 워크스페이스의 폴더입니다")]
    DifferentWorkspace,
    #[error("읽지 못했습니다: {0}")]
    ReadFailed(String),
    #[error("저장하지 못했습니다: {0}")]
    WriteFailed(String),
    #[error("휴지통으로 옮기지 못했습니다: {0}")]
    TrashFailed(String),
    #[error("이 운영체제에서는 지원하지 않습니다")]
    Unsupported,
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    pub fn read_failed(path: &Path, error: impl std::fmt::Display) -> Self {
        Self::ReadFailed(format!("{}: {error}", path.display()))
    }

    pub fn write_failed(path: &Path, error: impl std::fmt::Display) -> Self {
        Self::WriteFailed(format!("{}: {error}", path.display()))
    }

    fn code(&self) -> &'static str {
        match self {
            Self::InspectorStart(_) => "inspectorStart",
            Self::InspectorStopped => "inspectorStopped",
            Self::InspectorMessage(_) => "inspectorMessage",
            Self::InspectorBusy => "inspectorBusy",
            Self::PasswordMissing => "passwordMissing",
            Self::PasswordOriginMismatch => "passwordOriginMismatch",
            Self::InvalidAddress => "invalidAddress",
            Self::SecretStore(error) => match error.reason {
                Unavailable::Locked => "secretStoreLocked",
                Unavailable::Denied => "secretStoreDenied",
                Unavailable::Failed => "secretStore",
            },
            Self::DeleteWhileInspecting => "deleteWhileInspecting",
            Self::BrowserDownloadBusy => "browserDownloadBusy",
            Self::BrowserDownload(_) => "browserDownload",
            Self::FolderMissing(_) => "folderMissing",
            Self::NotFolder(_) => "notFolder",
            Self::NotWorkspace(_) => "notWorkspace",
            Self::WorkspaceBroken(_) => "workspaceBroken",
            Self::NewerFormat(_) => "newerFormat",
            Self::NoWorkspace => "noWorkspace",
            Self::InvalidName(_) => "invalidName",
            Self::InvalidSpec(_) => "invalidSpec",
            Self::FileInvalid { .. } => "fileInvalid",
            Self::Symlink(_) => "symlink",
            Self::FileChanged { .. } => "fileChanged",
            Self::FileMissing(_) => "fileMissing",
            Self::FileExists(_) => "fileExists",
            Self::FolderExists(_) => "folderExists",
            Self::AlreadyWorkspace(_) => "alreadyWorkspace",
            Self::DuplicateId(_) => "duplicateId",
            Self::LastProject => "lastProject",
            Self::DifferentWorkspace => "differentWorkspace",
            Self::ReadFailed(_) => "readFailed",
            Self::WriteFailed(_) => "writeFailed",
            Self::TrashFailed(_) => "trashFailed",
            Self::Unsupported => "unsupported",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let mut state = serializer.serialize_struct("AppError", 4)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        match self {
            Self::FileChanged { hash, .. } => state.serialize_field("hash", hash)?,
            Self::FileInvalid { reason, hash, .. } => {
                state.serialize_field("reason", reason)?;
                state.serialize_field("hash", hash)?;
            }
            Self::WorkspaceBroken(reason) | Self::InvalidSpec(reason) => {
                state.serialize_field("reason", reason)?;
            }
            _ => {}
        }
        state.end()
    }
}
