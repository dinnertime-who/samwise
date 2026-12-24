use serde::{Deserialize, Serialize};

use crate::error::{AppError, Result};

/// 명세의 id. 영문 소문자와 숫자 1~64자라서 파일 이름에 그대로 써도 폴더를 벗어나지 않는다.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Id(String);

impl Id {
    pub fn new(value: &str) -> Option<Self> {
        let valid = (1..=64).contains(&value.len())
            && value
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit());
        valid.then(|| Self(value.to_owned()))
    }

    /// 무작위 16자.
    pub fn random() -> Result<Self> {
        const CHARS: &[u8] = b"abcdefghijklmnopqrstuvwxyz0123456789";
        let mut bytes = [0_u8; 16];
        getrandom::fill(&mut bytes).map_err(|error| AppError::WriteFailed(error.to_string()))?;
        Ok(Self(
            bytes
                .iter()
                .map(|byte| char::from(CHARS[usize::from(*byte) % CHARS.len()]))
                .collect(),
        ))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for Id {
    type Error = String;

    fn try_from(value: String) -> std::result::Result<Self, Self::Error> {
        Self::new(&value).ok_or_else(|| format!("id 형식이 아닙니다: {value:?}"))
    }
}

impl From<Id> for String {
    fn from(id: Id) -> Self {
        id.0
    }
}

/// 시나리오 하나. 확인 기록과 결과는 폴더 경로가 아니라 이 id들로 찾는다.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScenarioKey {
    pub workspace_id: Id,
    pub project_id: Id,
    pub scenario_id: Id,
}

/// 상위 폴더 바로 아래 한 칸만 가리키는 폴더 이름.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FolderName(String);

impl FolderName {
    pub fn new(value: &str) -> Result<Self> {
        let valid = !value.is_empty()
            && value.len() <= 255
            && !value.starts_with('.')
            && !value.contains(['/', '\\', '\0']);
        if valid {
            Ok(Self(value.to_owned()))
        } else {
            Err(AppError::InvalidName(value.to_owned()))
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}
