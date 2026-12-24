//! 실행 전 확인. 시나리오마다 확인받은 계획을 앱 데이터의
//! `approvals/<워크스페이스>/<프로젝트>/<시나리오>.json`에 기억한다.
//!
//! 계획의 속은 해석하지 않는다. `approval`이 지난번과 같은지만 보고, `display`는 다음 확인 창이
//! 지난 값의 이름을 보여줄 수 있게 함께 둔다.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app_data::write_atomically;
use crate::error::{AppError, Result};
use crate::spec_files::{Id, ScenarioKey};

/// 검수기가 만든 계획.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Record {
    /// 지난번과 비교하는 값의 전부.
    pub approval: Value,
    /// 화면에 보여주는 값.
    pub display: Value,
}

/// 실행해도 된다는 표시. 지난번과 같거나 사용자가 확인한 때에만 만든다.
#[derive(Debug)]
pub struct Approved(());

#[derive(Debug)]
pub enum Check {
    Same(Approved),
    /// 처음이면 `None`, 아니면 지난번에 확인한 것.
    Changed(Option<Record>),
}

#[derive(Debug, Clone)]
pub struct Approvals {
    root: PathBuf,
}

impl Approvals {
    pub fn new(app_data: &Path) -> Self {
        Self {
            root: app_data.join("approvals"),
        }
    }

    fn folder(&self, workspace_id: &Id, project_id: &Id) -> PathBuf {
        self.root
            .join(workspace_id.as_str())
            .join(project_id.as_str())
    }

    fn file(&self, key: &ScenarioKey) -> PathBuf {
        self.folder(&key.workspace_id, &key.project_id)
            .join(format!("{}.json", key.scenario_id.as_str()))
    }

    /// 읽지 못하면 없는 것으로 보고 다시 확인받는다.
    pub fn check(&self, key: &ScenarioKey, approval: &Value) -> Check {
        let previous: Option<Record> = fs::read(self.file(key))
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok());
        match previous {
            Some(previous) if previous.approval == *approval => Check::Same(Approved(())),
            previous => Check::Changed(previous),
        }
    }

    /// 사용자가 확인한 계획을 기억한다.
    pub fn accept(&self, key: &ScenarioKey, record: &Record) -> Result<Approved> {
        let path = self.file(key);
        let bytes = serde_json::to_vec_pretty(record)
            .map_err(|error| AppError::write_failed(&path, error))?;
        write_atomically(&path, &bytes)?;
        Ok(Approved(()))
    }

    pub fn remove(&self, key: &ScenarioKey) -> Result<()> {
        let path = self.file(key);
        match fs::remove_file(&path) {
            Ok(()) => {
                // 비었으면 폴더도 지운다. 남아 있으면 실패하며 그래도 된다.
                let _ = fs::remove_dir(self.folder(&key.workspace_id, &key.project_id));
                Ok(())
            }
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
            Err(error) => Err(AppError::write_failed(&path, error)),
        }
    }

    /// 기록이 있는 시나리오.
    pub fn scenarios(&self, workspace_id: &Id, project_id: &Id) -> Vec<Id> {
        let Ok(entries) = fs::read_dir(self.folder(workspace_id, project_id)) else {
            return Vec::new();
        };
        entries
            .flatten()
            .filter_map(|entry| Id::new(entry.file_name().to_str()?.strip_suffix(".json")?))
            .collect()
    }
}
