//! 테스트 계정의 비밀번호. 권한마다 비밀번호와 입력해도 되는 출처를 OS 보안 저장소에 함께 둔다.
//! 찾는 값은 워크스페이스 id, 프로젝트 id, 권한 id다. 비밀번호를 화면으로 돌려주는 길은 없다.

pub mod commands;
#[cfg(target_os = "macos")]
mod keychain;
#[cfg(any(debug_assertions, test))]
mod memory;
#[cfg(test)]
mod tests;

use std::fmt;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Url};

#[cfg(any(debug_assertions, test))]
pub use memory::MemoryStore;

use crate::error::{AppError, Result};
use crate::spec_files::Id;

/// 비밀번호. 로그와 오류 문구에 나오지 않게 `Display`와 `Serialize`가 없다.
#[derive(Clone, PartialEq, Eq, Deserialize)]
pub struct Password(String);

impl Password {
    #[cfg(test)]
    pub fn new(value: String) -> Option<Self> {
        (!value.is_empty()).then_some(Self(value))
    }

    /// 보안 저장소에 적거나 검수기의 표준 입력으로 보낼 때만 쓴다.
    pub fn expose(&self) -> &str {
        &self.0
    }

    pub fn redact(&self, text: &str) -> String {
        text.replace(&self.0, "••••")
    }
}

impl fmt::Debug for Password {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Password(••••)")
    }
}

/// 비밀번호와, 그것을 입력해도 되는 출처(프로토콜, 호스트, 포트).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Credential {
    pub password: Password,
    pub origin: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct RoleKey {
    pub workspace_id: Id,
    pub project_id: Id,
    pub role_id: Id,
}

/// 보안 저장소를 열 수 없는 이유.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Unavailable {
    /// 잠겨 있고 푸는 창을 띄울 수 없다.
    Locked,
    /// 사용자가 거절했거나 암호가 틀렸다.
    Denied,
    Failed,
}

/// `message`에는 저장한 값을 넣지 않는다.
#[derive(Debug, Clone, thiserror::Error)]
#[error("{message}")]
pub struct StoreError {
    pub reason: Unavailable,
    pub message: String,
}

pub trait SecretStore: Send + Sync {
    /// 등록하지 않았으면 `None`.
    fn read(&self, key: &RoleKey) -> std::result::Result<Option<Credential>, StoreError>;
    /// 있으면 바꾼다.
    fn write(&self, key: &RoleKey, credential: &Credential) -> std::result::Result<(), StoreError>;
    /// 없는 것은 지운 것으로 본다.
    fn delete(&self, key: &RoleKey) -> std::result::Result<(), StoreError>;
}

/// 주소의 출처. 검수기가 `new URL(주소).origin`으로 만드는 것과 같은 모양이다.
pub fn origin_of(address: &str) -> Result<String> {
    Url::parse(address)
        .ok()
        .filter(|url| matches!(url.scheme(), "http" | "https") && url.host_str().is_some())
        .map(|url| url.origin().ascii_serialization())
        // 주소에 계정이 적혀 있을 수 있어 주소를 문구에 넣지 않는다.
        .ok_or(AppError::InvalidAddress)
}

/// 앱이 쓰는 보안 저장소를 등록한다.
pub fn manage(app: &AppHandle) {
    app.manage(platform_store());
}

/// `scripts/app-driver.mjs`로 켠 개발용 앱은 사용자의 키체인을 쓰지 않는다. 환경 변수
/// `SAMWISE_KEYCHAIN`의 키체인 파일을 쓰고, 없으면 메모리에만 둔다.
fn platform_store() -> Arc<dyn SecretStore> {
    #[cfg(debug_assertions)]
    if std::env::args().any(|argument| argument == "--dev-driver") {
        #[cfg(target_os = "macos")]
        if let Some(path) = std::env::var_os("SAMWISE_KEYCHAIN") {
            return Arc::new(keychain::Keychain::file(path.into()));
        }
        return Arc::new(MemoryStore::default());
    }
    #[cfg(target_os = "macos")]
    return Arc::new(keychain::Keychain::login());
    #[cfg(not(target_os = "macos"))]
    Arc::new(Unsupported)
}

#[cfg(not(target_os = "macos"))]
struct Unsupported;

#[cfg(not(target_os = "macos"))]
impl Unsupported {
    fn error() -> StoreError {
        StoreError {
            reason: Unavailable::Failed,
            message: AppError::Unsupported.to_string(),
        }
    }
}

#[cfg(not(target_os = "macos"))]
impl SecretStore for Unsupported {
    fn read(&self, _: &RoleKey) -> std::result::Result<Option<Credential>, StoreError> {
        Err(Self::error())
    }
    fn write(&self, _: &RoleKey, _: &Credential) -> std::result::Result<(), StoreError> {
        Err(Self::error())
    }
    fn delete(&self, _: &RoleKey) -> std::result::Result<(), StoreError> {
        Err(Self::error())
    }
}
