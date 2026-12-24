//! 이 기기에서 지울 것의 기록. 앱 데이터의 `cleanup.json`에 있다.
//!
//! 지우기 전에 휴지통으로 옮길 경로와 지울 것을 적어, 도중에 꺼지거나 지우지 못하면 다음에
//! 이어서 한다. 같은 id의 것을 새로 만드는 쪽은 `forget`으로 목록에서 뺀다. 지우는 일 자체는
//! 하지 않는다.

use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};

use crate::app_data::write_atomically;
use crate::error::{AppError, Result};
use crate::spec_files::Id;

/// 이 기기에서 지울 것 하나.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Item {
    /// 비밀번호와 허용한 출처.
    Password { project_id: Id, role_id: Id },
    /// 확인 기록과 결과.
    Scenario { project_id: Id, scenario_id: Id },
}

/// 지우기 한 번.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: Id,
    pub workspace_id: Id,
    /// 지울 때의 워크스페이스 폴더.
    pub root: PathBuf,
    /// 휴지통으로 옮길 파일이나 폴더. 워크스페이스 기준이다.
    pub path: PathBuf,
    pub items: Vec<Item>,
}

pub struct Cleanup {
    file: PathBuf,
    lock: Mutex<()>,
}

/// 기록을 읽고 고치는 동안의 잠금.
pub struct Journal<'a> {
    file: &'a PathBuf,
    _held: MutexGuard<'a, ()>,
}

impl Cleanup {
    pub fn new(app_data: &std::path::Path) -> Self {
        Self {
            file: app_data.join("cleanup.json"),
            lock: Mutex::new(()),
        }
    }

    pub fn lock(&self) -> Journal<'_> {
        Journal {
            file: &self.file,
            _held: self.lock.lock().unwrap_or_else(PoisonError::into_inner),
        }
    }
}

impl Journal<'_> {
    /// 읽을 수 없는 파일은 옆으로 옮기고 비어 있는 것으로 본다. 그대로 두면 다시 적지 못해
    /// 아무것도 지울 수 없게 된다.
    pub fn entries(&self) -> Result<Vec<Entry>> {
        let bytes = match fs::read(self.file) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(AppError::read_failed(self.file, error)),
        };
        match serde_json::from_slice(&bytes) {
            Ok(entries) => Ok(entries),
            Err(error) => {
                eprintln!("{}: {error}", self.file.display());
                let broken = self.file.with_extension("broken");
                fs::rename(self.file, &broken)
                    .map_err(|error| AppError::write_failed(&broken, error))?;
                Ok(Vec::new())
            }
        }
    }

    fn write(&self, entries: &[Entry]) -> Result<()> {
        let bytes = serde_json::to_vec_pretty(entries)
            .map_err(|error| AppError::write_failed(self.file, error))?;
        write_atomically(self.file, &bytes)
    }

    pub fn add(&mut self, entry: Entry) -> Result<()> {
        let mut entries = self.entries()?;
        entries.push(entry);
        self.write(&entries)
    }

    /// 남은 것만 적는다. 남은 것이 없으면 그 지우기를 뺀다.
    pub fn keep(&mut self, id: &Id, items: Vec<Item>) -> Result<()> {
        let mut entries = self.entries()?;
        for entry in &mut entries {
            if entry.id == *id {
                entry.items.clone_from(&items);
            }
        }
        entries.retain(|entry| !entry.items.is_empty());
        self.write(&entries)
    }

    pub fn remove(&mut self, id: &Id) -> Result<()> {
        self.keep(id, Vec::new())
    }

    /// 새로 만드는 것을 모든 지우기에서 뺀다.
    pub fn forget(&mut self, workspace_id: &Id, item: &Item) -> Result<()> {
        let mut entries = self.entries()?;
        let mut changed = false;
        for entry in entries
            .iter_mut()
            .filter(|entry| entry.workspace_id == *workspace_id)
        {
            let before = entry.items.len();
            entry.items.retain(|kept| kept != item);
            changed |= entry.items.len() != before;
        }
        if !changed {
            return Ok(());
        }
        entries.retain(|entry| !entry.items.is_empty());
        self.write(&entries)
    }
}
