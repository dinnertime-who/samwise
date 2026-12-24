use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::Id;

/// 화면이 명세 파일 하나를 가리키는 값. 경로는 Rust가 만든다.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SpecRef {
    Workspace,
    Project {
        project_id: Id,
    },
    /// `project_id`가 없으면 워크스페이스 컴포넌트다.
    Component {
        project_id: Option<Id>,
        id: Id,
    },
    Page {
        project_id: Id,
        id: Id,
    },
    Role {
        project_id: Id,
        id: Id,
    },
    Scenario {
        project_id: Id,
        id: Id,
    },
}

impl SpecRef {
    /// 파일이 속한 프로젝트.
    pub(super) fn project_id(&self) -> Option<&Id> {
        match self {
            Self::Workspace => None,
            Self::Component { project_id, .. } => project_id.as_ref(),
            Self::Project { project_id }
            | Self::Page { project_id, .. }
            | Self::Role { project_id, .. }
            | Self::Scenario { project_id, .. } => Some(project_id),
        }
    }

    /// 워크스페이스 기준 경로. `folder`는 `project_id()`의 프로젝트 폴더다.
    pub(super) fn relative_path(&self, folder: Option<&str>) -> PathBuf {
        let base = match folder {
            Some(folder) => PathBuf::from("projects").join(folder),
            None => PathBuf::new(),
        };
        let (kind, id) = match self {
            Self::Workspace => return base.join(super::WORKSPACE_FILE),
            Self::Project { .. } => return base.join("project.json"),
            Self::Component { id, .. } => ("components", id),
            Self::Page { id, .. } => ("pages", id),
            Self::Role { id, .. } => ("roles", id),
            Self::Scenario { id, .. } => ("scenarios", id),
        };
        base.join(kind).join(format!("{}.json", id.as_str()))
    }
}

/// 읽은 명세 파일.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpecFile {
    #[serde(rename = "ref")]
    pub spec_ref: SpecRef,
    pub hash: String,
    /// 파일이 바뀐 시각(ms).
    pub modified_at: u64,
    pub text: String,
}

/// 파일이나 폴더를 열지 않은 이유.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ProblemReason {
    InvalidId,
    IdMismatch,
    Symlink,
    Unreadable,
    InvalidJson,
    NewerFormat,
    DuplicateProjectId,
    MissingProjectFile,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileProblem {
    /// 워크스페이스 기준 경로.
    pub path: String,
    pub reason: ProblemReason,
    pub project_folder: Option<String>,
}

/// `projects/` 바로 아래의 폴더. `id`는 `project.json`을 읽지 못했으면 없다.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ProjectEntry {
    pub folder: String,
    pub id: Option<Id>,
}
