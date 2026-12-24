//! 검수 결과의 보관. 앱 데이터의 `results/<워크스페이스>/<프로젝트>/<시나리오>/<실행>/`에
//! 시나리오마다 최근 것만 둔다.
//!
//! 검수 중의 파일은 `inspection-tmp/` 아래에 두고, 끝난 결과 폴더만 이름 바꾸기 한 번으로
//! 옮긴다. 지울 때도 먼저 그 아래로 옮기므로, 도중에 꺼져도 반쯤 옮기거나 지운 결과는 목록에
//! 나오지 않는다.

use std::fs::{self, File};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::Value;

use crate::error::{AppError, Result};
use crate::spec_files::{Id, ScenarioKey};

pub const RESULT_FILE: &str = "result.json";
const KEPT_RUNS: usize = 5;
/// 실행 id의 앞부분. 끝난 시각(ms)을 이 자릿수로 적어 id의 순서가 시각의 순서가 된다.
const TIME_DIGITS: usize = 13;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Run {
    pub id: Id,
    /// 끝난 시각(ms).
    pub finished_at: u64,
}

#[derive(Debug, Clone)]
pub struct Results {
    root: PathBuf,
    temporary: PathBuf,
}

/// 검수 한 번이 쓰는 임시 폴더. 버리면 지운다. 살아 있는 동안 옆의 잠금 파일을 잡아, 다른
/// 프로세스의 `remove_leftovers`가 지우지 않는다.
#[derive(Debug)]
pub struct WorkDir {
    path: PathBuf,
    lock: PathBuf,
    _held: File,
}

impl WorkDir {
    /// 검수기가 결과를 쓰는 폴더.
    pub fn output(&self) -> PathBuf {
        self.path.join("output")
    }

    /// 고정한 글꼴을 두는 폴더.
    pub fn fonts(&self) -> PathBuf {
        self.path.join("fonts")
    }
}

impl Drop for WorkDir {
    fn drop(&mut self) {
        // 지우지 못하면 다음에 켤 때 지운다.
        let _ = fs::remove_dir_all(&self.path);
        let _ = fs::remove_file(&self.lock);
    }
}

impl Results {
    pub fn new(app_data: &Path) -> Self {
        Self {
            root: app_data.join("results"),
            temporary: app_data.join("inspection-tmp"),
        }
    }

    pub fn work_dir(&self) -> Result<WorkDir> {
        create_folders(&self.temporary)?;
        let name = Id::random()?;
        let lock = self.temporary.join(format!("{}.lock", name.as_str()));
        let held = File::create_new(&lock).map_err(|error| AppError::write_failed(&lock, error))?;
        held.lock()
            .map_err(|error| AppError::write_failed(&lock, error))?;
        let work = WorkDir {
            path: self.temporary.join(name.as_str()),
            lock,
            _held: held,
        };
        create_folders(&work.output())?;
        create_folders(&work.fonts())?;
        Ok(work)
    }

    /// 앱이 도중에 꺼져 남은 임시 폴더를 지운다. 지우지 못한 것은 남겨 둔다.
    pub fn remove_leftovers(&self) {
        let Ok(entries) = fs::read_dir(&self.temporary) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let lock = path.with_extension("lock");
            let in_use = File::open(&lock).is_ok_and(|file| file.try_lock().is_err());
            if in_use {
                continue;
            }
            let _ = if path.is_dir() {
                fs::remove_dir_all(&path)
            } else {
                fs::remove_file(&path)
            };
        }
    }

    fn scenario_folder(&self, target: &ScenarioKey) -> PathBuf {
        self.root
            .join(target.workspace_id.as_str())
            .join(target.project_id.as_str())
            .join(target.scenario_id.as_str())
    }

    pub fn run_folder(&self, target: &ScenarioKey, run: &Id) -> PathBuf {
        self.scenario_folder(target).join(run.as_str())
    }

    /// `output`을 새 결과로 옮기고 오래된 것을 지운다. 결과 파일이 없으면 옮기지 않는다.
    pub fn save(&self, target: &ScenarioKey, output: &Path) -> Result<Run> {
        let result = output.join(RESULT_FILE);
        if !result.is_file() {
            return Err(AppError::FileMissing(result.display().to_string()));
        }
        let folder = self.scenario_folder(target);
        create_folders(&folder)?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|elapsed| u64::try_from(elapsed.as_millis()).unwrap_or_default())
            .unwrap_or_default();
        // 시계가 뒤로 가거나 같은 ms에 끝나도 새 결과가 가장 최근이다.
        let finished_at = match self.list(target)?.first() {
            Some(newest) => now.max(newest.finished_at + 1),
            None => now,
        };
        let id = format!("{finished_at:0TIME_DIGITS$}{}", Id::random()?.as_str());
        let id = Id::new(&id).ok_or_else(|| AppError::write_failed(&folder, "실행 id"))?;
        let destination = self.run_folder(target, &id);
        fs::rename(output, &destination)
            .map_err(|error| AppError::write_failed(&destination, error))?;
        for old in self.list(target)?.into_iter().skip(KEPT_RUNS) {
            // 새 결과는 옮겼으므로, 오래된 것을 지우지 못해도 실패로 알리지 않는다.
            if let Err(error) = self.discard(&self.run_folder(target, &old.id)) {
                eprintln!("{error}");
            }
        }
        Ok(Run { id, finished_at })
    }

    /// 최근 것부터.
    pub fn list(&self, target: &ScenarioKey) -> Result<Vec<Run>> {
        let folder = self.scenario_folder(target);
        let entries = match fs::read_dir(&folder) {
            Ok(entries) => entries,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(AppError::read_failed(&folder, error)),
        };
        let mut runs: Vec<Run> = entries
            .flatten()
            .filter(|entry| entry.path().join(RESULT_FILE).is_file())
            .filter_map(|entry| {
                let id = Id::new(entry.file_name().to_str()?)?;
                let finished_at = id.as_str().get(..TIME_DIGITS)?.parse().ok()?;
                Some(Run { id, finished_at })
            })
            .collect();
        runs.sort_by(|a, b| b.id.as_str().cmp(a.id.as_str()));
        Ok(runs)
    }

    /// `result.json`의 내용.
    pub fn read(&self, target: &ScenarioKey, run: &Id) -> Result<Value> {
        read_result(&self.run_folder(target, run))
    }

    /// 시나리오의 결과를 모두 지운다.
    pub fn remove(&self, key: &ScenarioKey) -> Result<()> {
        let folder = self.scenario_folder(key);
        self.discard(&folder)?;
        // 빈 프로젝트 폴더도 지운다. 남아 있으면 실패하며 그래도 된다.
        if let Some(project) = folder.parent() {
            let _ = fs::remove_dir(project);
        }
        Ok(())
    }

    /// 결과 폴더가 있는 시나리오.
    pub fn scenarios(&self, workspace_id: &Id, project_id: &Id) -> Vec<Id> {
        let folder = self
            .root
            .join(workspace_id.as_str())
            .join(project_id.as_str());
        let Ok(entries) = fs::read_dir(folder) else {
            return Vec::new();
        };
        entries
            .flatten()
            .filter_map(|entry| Id::new(entry.file_name().to_str()?))
            .collect()
    }

    /// 임시 폴더로 옮긴 뒤 지운다. 없는 폴더는 지운 것으로 본다.
    fn discard(&self, folder: &Path) -> Result<()> {
        create_folders(&self.temporary)?;
        let trash = self.temporary.join(Id::random()?.as_str());
        match fs::rename(folder, &trash) {
            Ok(()) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(AppError::write_failed(folder, error)),
        }
        // 목록에서는 이미 빠졌다. 남으면 다음에 켤 때 지운다.
        let _ = fs::remove_dir_all(&trash);
        Ok(())
    }
}

/// `folder`의 `result.json`.
pub fn read_result(folder: &Path) -> Result<Value> {
    let path = folder.join(RESULT_FILE);
    let bytes = fs::read(&path).map_err(|error| match error.kind() {
        ErrorKind::NotFound => AppError::FileMissing(path.display().to_string()),
        _ => AppError::read_failed(&path, error),
    })?;
    serde_json::from_slice(&bytes).map_err(|error| AppError::read_failed(&path, error))
}

/// 결과 폴더 바로 아래의 이미지. 폴더 밖, 링크, 이미지가 아닌 파일은 내주지 않는다.
pub fn read_image(folder: &Path, name: &str) -> Option<Vec<u8>> {
    if name.starts_with('.') || name.contains(['/', '\\', '\0']) || !name.ends_with(".png") {
        return None;
    }
    let path = folder.join(name);
    // 링크는 `metadata`를 따라가지 않아야 걸린다.
    let is_file = fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file());
    is_file.then(|| fs::read(path).ok()).flatten()
}

fn create_folders(path: &Path) -> Result<()> {
    fs::create_dir_all(path).map_err(|error| AppError::write_failed(path, error))
}
