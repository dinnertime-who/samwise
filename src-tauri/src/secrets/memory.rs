//! 메모리에만 두는 저장소. 테스트와 개발용 앱 조작에 쓴다.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use super::{Credential, RoleKey, SecretStore, StoreError};

#[derive(Default)]
pub struct MemoryStore {
    items: Mutex<HashMap<RoleKey, Credential>>,
    /// 있으면 모든 요청이 이 오류다.
    failure: Mutex<Option<StoreError>>,
}

impl MemoryStore {
    fn items(&self) -> Result<MutexGuard<'_, HashMap<RoleKey, Credential>>, StoreError> {
        let failure = self.failure.lock().unwrap_or_else(PoisonError::into_inner);
        match failure.as_ref() {
            Some(error) => Err(error.clone()),
            None => Ok(self.items.lock().unwrap_or_else(PoisonError::into_inner)),
        }
    }

    #[cfg(test)]
    pub fn fail_with(&self, failure: Option<StoreError>) {
        *self.failure.lock().unwrap_or_else(PoisonError::into_inner) = failure;
    }
}

impl SecretStore for MemoryStore {
    fn read(&self, key: &RoleKey) -> Result<Option<Credential>, StoreError> {
        Ok(self.items()?.get(key).cloned())
    }

    fn write(&self, key: &RoleKey, credential: &Credential) -> Result<(), StoreError> {
        self.items()?.insert(key.clone(), credential.clone());
        Ok(())
    }

    fn delete(&self, key: &RoleKey) -> Result<(), StoreError> {
        self.items()?.remove(key);
        Ok(())
    }
}
