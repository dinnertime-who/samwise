//! macOS 키체인. 항목의 값은 `{ origin, password }` JSON이라 둘이 함께 바뀌고 함께 지워진다.

use std::ffi::c_void;
use std::path::PathBuf;

use core_foundation::base::TCFType;
use security_framework::base::Error;
use security_framework::os::macos::keychain::SecKeychain;
use serde::{Deserialize, Serialize};

use super::{Credential, Password, RoleKey, SecretStore, StoreError, Unavailable};

const SERVICE: &str = "dev.dinnertime.samwise";
const NOT_FOUND: i32 = -25300;
const USER_CANCELED: i32 = -128;
const AUTH_FAILED: i32 = -25293;
const INTERACTION_NOT_ALLOWED: i32 = -25308;
const INTERACTION_REQUIRED: i32 = -25315;

const UNLOCKED_STATE: u32 = 1;

#[link(name = "Security", kind = "framework")]
unsafe extern "C" {
    fn SecKeychainGetStatus(keychain: *const c_void, status: *mut u32) -> i32;
}

pub struct Keychain {
    /// 없으면 사용자의 기본 키체인이다.
    file: Option<PathBuf>,
}

#[derive(Serialize)]
struct Written<'a> {
    origin: &'a str,
    password: &'a str,
}

#[derive(Deserialize)]
struct Stored {
    origin: String,
    password: Password,
}

impl Keychain {
    pub fn login() -> Self {
        Self { file: None }
    }

    #[cfg(any(debug_assertions, test))]
    pub fn file(path: PathBuf) -> Self {
        Self { file: Some(path) }
    }

    fn open(&self) -> Result<SecKeychain, StoreError> {
        match &self.file {
            None => SecKeychain::default().map_err(|error| store_error(None, error)),
            // 없는 파일을 열어도 성공하므로 먼저 본다.
            Some(path) if !path.is_file() => Err(StoreError {
                reason: Unavailable::Failed,
                message: format!("키체인 파일이 없습니다: {}", path.display()),
            }),
            Some(path) => SecKeychain::open(path).map_err(|error| store_error(None, error)),
        }
    }
}

fn account(key: &RoleKey) -> String {
    format!(
        "{}/{}/{}",
        key.workspace_id.as_str(),
        key.project_id.as_str(),
        key.role_id.as_str()
    )
}

fn is_locked(keychain: &SecKeychain) -> bool {
    let mut status = 0;
    // SAFETY: `keychain`이 참조를 갖고 있는 동안 부르고, `status`는 쓸 수 있는 자리다.
    let code =
        unsafe { SecKeychainGetStatus(keychain.as_concrete_TypeRef().cast(), &raw mut status) };
    code == 0 && status & UNLOCKED_STATE == 0
}

/// 잠긴 키체인은 푸는 창을 띄우지 못하거나 사용자가 닫으면 거절과 같은 코드를 내므로, 상태를
/// 보고 가른다.
fn store_error(keychain: Option<&SecKeychain>, error: Error) -> StoreError {
    let reason = match error.code() {
        INTERACTION_NOT_ALLOWED | INTERACTION_REQUIRED => Unavailable::Locked,
        USER_CANCELED | AUTH_FAILED if keychain.is_some_and(is_locked) => Unavailable::Locked,
        USER_CANCELED | AUTH_FAILED => Unavailable::Denied,
        _ => Unavailable::Failed,
    };
    let message = error
        .message()
        .unwrap_or_else(|| format!("키체인 오류 {}", error.code()));
    StoreError { reason, message }
}

impl SecretStore for Keychain {
    fn read(&self, key: &RoleKey) -> Result<Option<Credential>, StoreError> {
        let keychain = self.open()?;
        let bytes = match keychain.find_generic_password(SERVICE, &account(key)) {
            Ok((bytes, _)) => bytes,
            Err(error) if error.code() == NOT_FOUND => return Ok(None),
            Err(error) => return Err(store_error(Some(&keychain), error)),
        };
        // 해석 오류의 문구에는 값의 일부가 들어갈 수 있어 옮기지 않는다.
        let stored: Stored = serde_json::from_slice(&bytes).map_err(|_| StoreError {
            reason: Unavailable::Failed,
            message: "저장한 값을 읽지 못했습니다. 비밀번호를 다시 등록해 주세요".into(),
        })?;
        Ok(Some(Credential {
            password: stored.password,
            origin: stored.origin,
        }))
    }

    fn write(&self, key: &RoleKey, credential: &Credential) -> Result<(), StoreError> {
        let value = serde_json::to_vec(&Written {
            origin: &credential.origin,
            password: credential.password.expose(),
        })
        .map_err(|_| StoreError {
            reason: Unavailable::Failed,
            message: "저장할 값을 만들지 못했습니다".into(),
        })?;
        let keychain = self.open()?;
        keychain
            .set_generic_password(SERVICE, &account(key), &value)
            .map_err(|error| store_error(Some(&keychain), error))
    }

    fn delete(&self, key: &RoleKey) -> Result<(), StoreError> {
        let keychain = self.open()?;
        let account = account(key);
        match keychain.find_generic_password(SERVICE, &account) {
            Ok((_, item)) => item.delete(),
            Err(error) if error.code() == NOT_FOUND => return Ok(()),
            Err(error) => return Err(store_error(Some(&keychain), error)),
        }
        // `delete`는 결과를 알려주지 않으므로 없어졌는지 다시 본다.
        match keychain.find_generic_password(SERVICE, &account) {
            Err(error) if error.code() == NOT_FOUND => Ok(()),
            Err(error) => Err(store_error(Some(&keychain), error)),
            Ok(_) => Err(StoreError {
                reason: Unavailable::Denied,
                message: "키체인 항목을 지우지 못했습니다".into(),
            }),
        }
    }
}
