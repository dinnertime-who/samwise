//! 시나리오, 권한, 프로젝트를 지울 때 이 기기의 비밀번호, 확인 기록, 결과를 함께 지운다.
//!
//! 휴지통으로 옮기기 전에 `cleanup`에 적고, 옮긴 뒤에 지운다. 도중에 꺼지면 `resume`이 옮겼는지
//! 보고 이어서 지우거나 적은 것을 버린다. 옮기지 못하면 아무것도 지우지 않는다.

use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;

use super::open::OpenedWorkspace;
use super::projects;
use crate::cleanup::{Cleanup, Entry, Item, Journal};
use crate::error::Result;
use crate::inspector::{Hold, Results};
use crate::run_approval::Approvals;
use crate::secrets::{RoleKey, SecretStore};
use crate::spec_files::{
    Id, Locked, ScenarioKey, SpecRef, SpecStore, WORKSPACE_FILE, parse_header,
};

/// 이 기기에 남는 것.
pub struct Device {
    pub approvals: Approvals,
    pub results: Results,
    pub secrets: Arc<dyn SecretStore>,
    pub cleanup: Arc<Cleanup>,
}

/// 지우기 전에 알리는, 이 기기에서 함께 지울 것.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeletionPreview {
    /// 등록한 비밀번호의 수.
    pub passwords: usize,
    /// 보안 저장소를 열 수 없어 비밀번호가 있는지 모른다.
    pub passwords_unknown: bool,
    /// 확인 기록이 있는 시나리오의 수.
    pub approvals: usize,
    /// 보관한 검수 결과의 수.
    pub results: usize,
}

impl Device {
    fn items(&self, locked: &Locked<'_>, spec_ref: &SpecRef) -> Result<Vec<Item>> {
        Ok(match spec_ref {
            SpecRef::Scenario { project_id, id } => vec![Item::Scenario {
                project_id: project_id.clone(),
                scenario_id: id.clone(),
            }],
            SpecRef::Role { project_id, id } => vec![Item::Password {
                project_id: project_id.clone(),
                role_id: id.clone(),
            }],
            SpecRef::Project { project_id } => {
                let folder = locked.root().join(locked.relative_path(spec_ref)?);
                let folder = folder.parent().map(Path::to_path_buf).unwrap_or_default();
                let workspace_id = locked.workspace_id();
                let mut scenarios: BTreeSet<String> = file_ids(&folder.join("scenarios"))
                    .into_iter()
                    .map(String::from)
                    .collect();
                // 파일은 없고 이 기기에 기록만 남은 시나리오도 지운다.
                scenarios.extend(
                    self.approvals
                        .scenarios(workspace_id, project_id)
                        .into_iter()
                        .chain(self.results.scenarios(workspace_id, project_id))
                        .map(String::from),
                );
                let scenarios = scenarios
                    .iter()
                    .filter_map(|id| Id::new(id))
                    .map(|scenario_id| Item::Scenario {
                        project_id: project_id.clone(),
                        scenario_id,
                    });
                let roles =
                    file_ids(&folder.join("roles"))
                        .into_iter()
                        .map(|role_id| Item::Password {
                            project_id: project_id.clone(),
                            role_id,
                        });
                scenarios.chain(roles).collect()
            }
            _ => Vec::new(),
        })
    }

    pub fn preview(&self, store: &SpecStore, spec_ref: &SpecRef) -> Result<DeletionPreview> {
        let locked = store.locked()?;
        let workspace_id = locked.workspace_id().clone();
        let items = self.items(&locked, spec_ref)?;
        drop(locked);
        let mut preview = DeletionPreview::default();
        for item in items {
            match item {
                Item::Password {
                    project_id,
                    role_id,
                } => {
                    let key = RoleKey {
                        workspace_id: workspace_id.clone(),
                        project_id,
                        role_id,
                    };
                    match self.secrets.read(&key) {
                        Ok(found) => preview.passwords += usize::from(found.is_some()),
                        Err(_) => preview.passwords_unknown = true,
                    }
                }
                Item::Scenario {
                    project_id,
                    scenario_id,
                } => {
                    let approved = self
                        .approvals
                        .scenarios(&workspace_id, &project_id)
                        .contains(&scenario_id);
                    preview.approvals += usize::from(approved);
                    let key = ScenarioKey {
                        workspace_id: workspace_id.clone(),
                        project_id,
                        scenario_id,
                    };
                    preview.results += self.results.list(&key)?.len();
                }
            }
        }
        Ok(preview)
    }

    /// 컴포넌트, 페이지, 권한, 시나리오 파일을 휴지통으로 옮긴다. `Hold`가 있는 동안은 검수가
    /// 시작되지 않는다.
    pub fn trash_spec(
        &self,
        _hold: &Hold,
        store: &SpecStore,
        spec_ref: &SpecRef,
        expected_hash: &str,
    ) -> Result<()> {
        let mut locked = store.locked()?;
        let items = self.items(&locked, spec_ref)?;
        if items.is_empty() {
            return locked.trash_spec(spec_ref, expected_hash);
        }
        let path = locked.relative_path(spec_ref)?;
        let entry = entry_for(&locked, path, items)?;
        self.delete(entry, || locked.trash_spec(spec_ref, expected_hash))
    }

    pub fn trash_project(
        &self,
        _hold: &Hold,
        store: &SpecStore,
        project_id: &Id,
    ) -> Result<OpenedWorkspace> {
        let mut locked = store.locked()?;
        let folder = projects::trashable_folder(&locked, project_id)?;
        let spec_ref = SpecRef::Project {
            project_id: project_id.clone(),
        };
        let items = self.items(&locked, &spec_ref)?;
        let entry = entry_for(&locked, folder.clone(), items)?;
        self.delete(entry, || projects::trash_folder(&mut locked, &folder))
    }

    fn delete<T>(&self, entry: Entry, trash: impl FnOnce() -> Result<T>) -> Result<T> {
        if entry.items.is_empty() {
            return trash();
        }
        // 옮기는 동안 `resume`이 이 기록을 보지 않게 끝까지 잠근다.
        let mut journal = self.cleanup.lock();
        journal.add(entry.clone())?;
        match trash() {
            Ok(value) => {
                self.clear(&mut journal, &entry);
                Ok(value)
            }
            Err(error) => {
                journal.remove(&entry.id)?;
                Err(error)
            }
        }
    }

    /// 지우지 못한 것은 남겨 다음에 다시 한다. 파일은 이미 옮겼으므로 실패로 알리지 않는다.
    fn clear(&self, journal: &mut Journal<'_>, entry: &Entry) {
        let left: Vec<Item> = entry
            .items
            .iter()
            .filter(|item| {
                self.clear_item(&entry.workspace_id, item)
                    .inspect_err(|error| eprintln!("{error}"))
                    .is_err()
            })
            .cloned()
            .collect();
        if let Err(error) = journal.keep(&entry.id, left) {
            eprintln!("{error}");
        }
    }

    fn clear_item(&self, workspace_id: &Id, item: &Item) -> Result<()> {
        match item {
            Item::Password {
                project_id,
                role_id,
            } => Ok(self.secrets.delete(&RoleKey {
                workspace_id: workspace_id.clone(),
                project_id: project_id.clone(),
                role_id: role_id.clone(),
            })?),
            Item::Scenario {
                project_id,
                scenario_id,
            } => {
                let key = ScenarioKey {
                    workspace_id: workspace_id.clone(),
                    project_id: project_id.clone(),
                    scenario_id: scenario_id.clone(),
                };
                self.approvals.remove(&key)?;
                self.results.remove(&key)
            }
        }
    }

    /// 적어 둔 지우기를 이어서 한다. `opened`는 지금 연 워크스페이스의 폴더와 id다. 적힌
    /// 폴더에 그 워크스페이스가 없고 연 것도 아니면 미룬다.
    pub fn resume(&self, opened: Option<(&Path, &Id)>) -> Result<()> {
        let mut journal = self.cleanup.lock();
        for entry in journal.entries()? {
            let root = if holds_workspace(&entry.root, &entry.workspace_id) {
                entry.root.as_path()
            } else {
                match opened {
                    Some((root, id)) if *id == entry.workspace_id => root,
                    _ => continue,
                }
            };
            match fs::symlink_metadata(root.join(&entry.path)) {
                // 옮기기 전에 멈췄다.
                Ok(_) => journal.remove(&entry.id)?,
                Err(error) if error.kind() == ErrorKind::NotFound => {
                    self.clear(&mut journal, &entry);
                }
                Err(error) => eprintln!("{}: {error}", root.join(&entry.path).display()),
            }
        }
        Ok(())
    }
}

fn entry_for(locked: &Locked<'_>, path: PathBuf, items: Vec<Item>) -> Result<Entry> {
    Ok(Entry {
        id: Id::random()?,
        workspace_id: locked.workspace_id().clone(),
        root: locked.root().to_path_buf(),
        path,
        items,
    })
}

fn holds_workspace(root: &Path, workspace_id: &Id) -> bool {
    fs::read(root.join(WORKSPACE_FILE))
        .ok()
        .and_then(|bytes| parse_header(&bytes).ok())
        .is_some_and(|id| id == *workspace_id)
}

/// 폴더에 있는 명세 파일의 이름이 가리키는 id. 깨진 파일도 센다.
fn file_ids(folder: &Path) -> Vec<Id> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| Id::new(entry.file_name().to_str()?.strip_suffix(".json")?))
        .collect()
}
