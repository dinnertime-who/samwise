//! 지우기 이어 하기.

use std::fs;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde_json::json;
use tempfile::TempDir;

use super::deletion::Device;
use crate::cleanup::Cleanup;
use crate::error::{AppError, Result};
use crate::inspector::{Results, idle_runner};
use crate::run_approval::{Approvals, Check, Record};
use crate::secrets::commands::register;
use crate::secrets::{MemoryStore, Password, RoleKey, SecretStore, StoreError, Unavailable};
use crate::spec_files::{Id, ScenarioKey, SpecRef, SpecStore, Trash, hash_of};

fn id(value: &str) -> Id {
    Id::new(value).unwrap()
}

fn remove(path: &Path) -> Result<()> {
    let removed = if path.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    };
    removed.map_err(|error| AppError::TrashFailed(error.to_string()))
}

/// 옮긴 직후에 앱이 꺼진 것.
fn moved_then_stopped(path: &Path) -> Result<()> {
    remove(path)?;
    panic!("앱이 꺼졌습니다");
}

/// 옮기기 전에 앱이 꺼진 것.
fn stopped_before_moving(_: &Path) -> Result<()> {
    panic!("앱이 꺼졌습니다");
}

fn refuses(_: &Path) -> Result<()> {
    Err(AppError::TrashFailed("거절".into()))
}

struct Fixture {
    folder: TempDir,
    secrets: Arc<MemoryStore>,
}

impl Fixture {
    fn new() -> Self {
        let folder = TempDir::new().unwrap();
        let fixture = Self {
            folder,
            secrets: Arc::default(),
        };
        fixture.write("workspace.samwise", "w1");
        for project in ["a", "b"] {
            fixture.write(&format!("projects/{project}/project.json"), project);
        }
        fixture.write("projects/a/scenarios/s1.json", "s1");
        fixture.write("projects/a/roles/admin.json", "admin");
        fixture
    }

    fn root(&self) -> PathBuf {
        self.folder.path().join("workspace")
    }

    fn data(&self) -> PathBuf {
        self.folder.path().join("data")
    }

    fn write(&self, path: &str, id: &str) {
        let path = self.root().join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text(id)).unwrap();
    }

    fn store(&self, trash: Trash) -> Arc<SpecStore> {
        let store = SpecStore::new(trash);
        store.open(&self.root()).unwrap();
        Arc::new(store)
    }

    /// 앱을 새로 켠 것처럼 만든다.
    fn device(&self) -> Device {
        Device {
            approvals: Approvals::new(&self.data()),
            results: Results::new(&self.data()),
            secrets: Arc::clone(&self.secrets) as Arc<dyn SecretStore>,
            cleanup: Arc::new(Cleanup::new(&self.data())),
        }
    }

    fn role(role: &str) -> RoleKey {
        RoleKey {
            workspace_id: id("w1"),
            project_id: id("a"),
            role_id: id(role),
        }
    }

    fn scenario(scenario: &str) -> ScenarioKey {
        ScenarioKey {
            workspace_id: id("w1"),
            project_id: id("a"),
            scenario_id: id(scenario),
        }
    }

    /// 비밀번호, 확인 기록, 결과를 하나씩 남긴다.
    fn leave_traces(&self, scenario: &str) {
        let device = self.device();
        let password = Password::new("secret".into()).unwrap();
        let address = "http://localhost:3000";
        register(
            self.secrets.as_ref(),
            &device.cleanup,
            &Self::role("admin"),
            password,
            address,
        )
        .unwrap();
        let record = Record {
            approval: json!(1),
            display: json!(1),
        };
        let key = Self::scenario(scenario);
        device.approvals.accept(&key, &record).unwrap();
        let work = device.results.work_dir().unwrap();
        fs::write(work.output().join("result.json"), "{}").unwrap();
        device.results.save(&key, &work.output()).unwrap();
    }

    fn has_password(&self) -> bool {
        self.secrets.read(&Self::role("admin")).unwrap().is_some()
    }

    /// 확인 기록과 결과가 있는지.
    fn has_history(&self, scenario: &str) -> (bool, bool) {
        let device = self.device();
        let key = Self::scenario(scenario);
        let approved = matches!(device.approvals.check(&key, &json!(1)), Check::Same(_));
        (approved, !device.results.list(&key).unwrap().is_empty())
    }

    fn delete(&self, device: &Device, trash: Trash, spec_ref: &SpecRef, name: &str) -> Result<()> {
        let store = self.store(trash);
        let runner = idle_runner(&self.data(), Arc::clone(&store));
        let hold = runner.hold().unwrap();
        device.trash_spec(&hold, &store, spec_ref, &hash_of(text(name).as_bytes()))
    }

    /// 지우다가 앱이 꺼진다.
    fn crash_while_deleting(&self, trash: Trash, spec_ref: &SpecRef, name: &str) {
        let device = self.device();
        let outcome = catch_unwind(AssertUnwindSafe(|| {
            self.delete(&device, trash, spec_ref, name)
        }));
        assert!(outcome.is_err());
    }
}

fn text(id: &str) -> String {
    format!("{{\"formatVersion\":1,\"id\":\"{id}\"}}")
}

fn scenario_ref() -> SpecRef {
    SpecRef::Scenario {
        project_id: id("a"),
        id: id("s1"),
    }
}

fn role_ref() -> SpecRef {
    SpecRef::Role {
        project_id: id("a"),
        id: id("admin"),
    }
}

#[test]
fn deletes_the_password_with_the_role_and_the_history_with_the_scenario() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    let device = fixture.device();

    let preview = device
        .preview(&fixture.store(remove), &scenario_ref())
        .unwrap();
    assert_eq!(
        (preview.passwords, preview.approvals, preview.results),
        (0, 1, 1)
    );
    fixture
        .delete(&device, remove, &scenario_ref(), "s1")
        .unwrap();
    assert_eq!(fixture.has_history("s1"), (false, false));
    assert!(fixture.has_password());

    fixture
        .delete(&device, remove, &role_ref(), "admin")
        .unwrap();
    assert!(!fixture.has_password());
}

#[test]
fn deletes_everything_of_a_project_even_for_scenarios_without_a_file() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    // git이 파일만 지운 시나리오.
    fixture.leave_traces("gone");
    let store = fixture.store(remove);
    let device = fixture.device();
    let project = SpecRef::Project {
        project_id: id("a"),
    };
    let preview = device.preview(&store, &project).unwrap();
    assert_eq!(
        (preview.passwords, preview.approvals, preview.results),
        (1, 2, 2)
    );

    let runner = idle_runner(&fixture.data(), Arc::clone(&store));
    let hold = runner.hold().unwrap();
    device.trash_project(&hold, &store, &id("a")).unwrap();

    assert!(!fixture.has_password());
    assert_eq!(fixture.has_history("s1"), (false, false));
    assert_eq!(fixture.has_history("gone"), (false, false));
}

#[test]
fn deletes_nothing_when_the_file_could_not_be_moved() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    let device = fixture.device();
    let failed = fixture.delete(&device, refuses, &scenario_ref(), "s1");
    assert!(matches!(failed, Err(AppError::TrashFailed(_))));
    // 나중에 파일이 앱 밖에서 없어져도, 거절된 지우기는 이어 하지 않는다.
    remove(&fixture.root().join("projects/a/scenarios/s1.json")).unwrap();
    fixture.device().resume(None).unwrap();
    assert_eq!(fixture.has_history("s1"), (true, true));
}

#[test]
fn finishes_a_deletion_that_stopped_after_the_move() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    fixture.crash_while_deleting(moved_then_stopped, &scenario_ref(), "s1");
    assert_eq!(fixture.has_history("s1"), (true, true));

    fixture.device().resume(None).unwrap();
    assert_eq!(fixture.has_history("s1"), (false, false));
}

#[test]
fn drops_a_deletion_that_stopped_before_the_move() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    fixture.crash_while_deleting(stopped_before_moving, &role_ref(), "admin");
    fixture.device().resume(None).unwrap();
    assert!(fixture.has_password());
    // 버린 기록은 파일이 나중에 없어져도 다시 살아나지 않는다.
    remove(&fixture.root().join("projects/a/roles/admin.json")).unwrap();
    fixture.device().resume(None).unwrap();
    assert!(fixture.has_password());
}

#[test]
fn retries_what_it_could_not_delete_but_keeps_what_was_made_again() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    let locked = StoreError {
        reason: Unavailable::Locked,
        message: "잠김".into(),
    };
    fixture.secrets.fail_with(Some(locked.clone()));
    // 파일은 옮겼으므로 지우기는 성공이다.
    fixture
        .delete(&fixture.device(), remove, &role_ref(), "admin")
        .unwrap();
    fixture.secrets.fail_with(None);
    assert!(fixture.has_password());

    fixture.device().resume(None).unwrap();
    assert!(!fixture.has_password());

    // 같은 권한이 git으로 돌아왔다가 다시 지워진다. 미룬 사이 새로 등록한 것은 남는다.
    fixture.write("projects/a/roles/admin.json", "admin");
    fixture.leave_traces("s1");
    fixture.secrets.fail_with(Some(locked));
    fixture
        .delete(&fixture.device(), remove, &role_ref(), "admin")
        .unwrap();
    fixture.secrets.fail_with(None);
    fixture.leave_traces("s1");
    fixture.device().resume(None).unwrap();
    assert!(fixture.has_password());
}

#[test]
fn waits_for_a_workspace_folder_that_cannot_be_found() {
    let fixture = Fixture::new();
    fixture.leave_traces("s1");
    fixture.crash_while_deleting(moved_then_stopped, &scenario_ref(), "s1");
    let moved = fixture.folder.path().join("moved");
    fs::rename(fixture.root(), &moved).unwrap();

    fixture.device().resume(None).unwrap();
    fixture
        .device()
        .resume(Some((&moved, &id("other"))))
        .unwrap();
    assert_eq!(fixture.has_history("s1"), (true, true));

    fixture.device().resume(Some((&moved, &id("w1")))).unwrap();
    assert_eq!(fixture.has_history("s1"), (false, false));
}
