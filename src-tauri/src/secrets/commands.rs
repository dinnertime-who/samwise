use std::sync::Arc;

use serde::Serialize;
use tauri::State;

use super::{Credential, Password, RoleKey, SecretStore, Unavailable, origin_of};
use crate::cleanup::{Cleanup, Item};
use crate::error::{AppError, Result};
use crate::spec_files::{Id, SpecStore};

type Store<'a> = State<'a, Arc<SpecStore>>;
type Secrets<'a> = State<'a, Arc<dyn SecretStore>>;

/// 이 기기의 비밀번호 상태. 비밀번호는 담지 않는다.
#[derive(Debug, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum PasswordStatus {
    Registered {
        origin: String,
    },
    Missing,
    Unavailable {
        reason: Unavailable,
        message: String,
    },
}

fn role_key(store: &SpecStore, project_id: Id, role_id: Id) -> Result<RoleKey> {
    Ok(RoleKey {
        workspace_id: store.locked()?.workspace_id().clone(),
        project_id,
        role_id,
    })
}

pub fn status(secrets: &dyn SecretStore, key: &RoleKey) -> PasswordStatus {
    match secrets.read(key) {
        Ok(Some(credential)) => PasswordStatus::Registered {
            origin: credential.origin,
        },
        Ok(None) => PasswordStatus::Missing,
        Err(error) => PasswordStatus::Unavailable {
            reason: error.reason,
            message: error.message,
        },
    }
}

/// `address`는 검수 주소다. 그 출처에만 이 비밀번호를 입력한다. 이미 있으면 바꾼다.
pub fn register(
    secrets: &dyn SecretStore,
    cleanup: &Cleanup,
    key: &RoleKey,
    password: Password,
    address: &str,
) -> Result<PasswordStatus> {
    if password.expose().is_empty() {
        return Err(AppError::PasswordMissing);
    }
    let origin = origin_of(address)?;
    // 미뤄 둔 지우기가 새 비밀번호를 지우지 않게, 쓰는 동안 기록을 잠근다.
    let mut journal = cleanup.lock();
    journal.forget(
        &key.workspace_id,
        &Item::Password {
            project_id: key.project_id.clone(),
            role_id: key.role_id.clone(),
        },
    )?;
    secrets.write(
        key,
        &Credential {
            password,
            origin: origin.clone(),
        },
    )?;
    Ok(PasswordStatus::Registered { origin })
}

#[tauri::command(async)]
pub fn register_password(
    store: Store<'_>,
    secrets: Secrets<'_>,
    cleanup: State<'_, Arc<Cleanup>>,
    project_id: Id,
    role_id: Id,
    password: Password,
    address: String,
) -> Result<PasswordStatus> {
    let key = role_key(&store, project_id, role_id)?;
    register(secrets.as_ref(), &cleanup, &key, password, &address)
}

#[tauri::command(async)]
pub fn remove_password(
    store: Store<'_>,
    secrets: Secrets<'_>,
    project_id: Id,
    role_id: Id,
) -> Result<()> {
    let key = role_key(&store, project_id, role_id)?;
    Ok(secrets.delete(&key)?)
}

#[tauri::command(async)]
pub fn password_status(
    store: Store<'_>,
    secrets: Secrets<'_>,
    project_id: Id,
    role_id: Id,
) -> Result<PasswordStatus> {
    let key = role_key(&store, project_id, role_id)?;
    Ok(status(secrets.as_ref(), &key))
}
