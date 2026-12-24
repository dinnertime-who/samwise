use serde::ser::{Serialize, SerializeStruct, Serializer};

/// 화면으로 넘기는 오류. `code`로 종류를 구분하고 `message`를 보여준다.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("검수기를 시작하지 못했습니다: {0}")]
    InspectorStart(String),
    #[error("검수기가 도중에 꺼졌습니다")]
    InspectorStopped,
    #[error("검수기의 메시지를 읽지 못했습니다: {0}")]
    InspectorMessage(#[from] serde_json::Error),
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    fn code(&self) -> &'static str {
        match self {
            Self::InspectorStart(_) => "inspectorStart",
            Self::InspectorStopped => "inspectorStopped",
            Self::InspectorMessage(_) => "inspectorMessage",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}
