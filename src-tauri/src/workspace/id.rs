use serde::{Deserialize, Serialize};

use crate::error::{AppError, Result};

/// 워크스페이스의 id. 영문 소문자와 숫자 1~64자다.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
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
