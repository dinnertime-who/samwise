use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tempfile::TempDir;

use super::browser::{Browsers, Download};
use super::process::InspectorPaths;
use super::results::{Results, Scope, Target};
use super::run::{Ended, Inspector, Password, Planned, Prepared, Timing, require_local};
use crate::error::{AppError, Result};
use crate::spec_files::{Id, SpecStore};

const SECRET: &str = "s3cret-pass";

fn id(value: &str) -> Id {
    Id::new(value).unwrap()
}

fn node() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(format!(
        "binaries/inspector-node-{}{}",
        env!("TAURI_ENV_TARGET_TRIPLE"),
        std::env::consts::EXE_SUFFIX
    ))
}

fn alive(pid: &str) -> bool {
    Command::new("/bin/kill")
        .args(["-0", pid])
        .stderr(std::process::Stdio::null())
        .status()
        .unwrap()
        .success()
}

/// 부모를 잃은 프로세스는 조금 뒤에 사라진다.
fn assert_gone(pid: &str) {
    let deadline = Instant::now() + Duration::from_secs(3);
    while alive(pid) {
        assert!(Instant::now() < deadline, "프로세스 {pid}가 남았습니다");
        thread::sleep(Duration::from_millis(20));
    }
}

fn not_trashed(_: &Path) -> Result<()> {
    Err(AppError::Unsupported)
}

struct Fixture {
    folder: TempDir,
    store: SpecStore,
    results: Results,
    inspector: Inspector,
}

impl Fixture {
    fn new() -> Self {
        let folder = TempDir::new().unwrap();
        let write = |path: &str, contents: &[u8]| {
            let path = folder.path().join(path);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, contents).unwrap();
        };
        let spec = |id: &str| format!("{{\"formatVersion\":1,\"id\":\"{id}\"}}");
        write("workspace/samwise.json", spec("w1").as_bytes());
        write("workspace/projects/a/project.json", spec("p1").as_bytes());
        write(
            "workspace/projects/a/pages/home.json",
            spec("home").as_bytes(),
        );
        write("workspace/projects/a/pages/broken.json", b"{");
        write(
            "inspector/main.mjs",
            include_bytes!("tests/fake-inspector.mjs"),
        );
        fs::create_dir(folder.path().join("browsers")).unwrap();
        let store = SpecStore::new(not_trashed);
        store.open(&folder.path().join("workspace")).unwrap();
        let results = Results::new(&folder.path().join("data"));
        let paths = InspectorPaths {
            node: node(),
            root: folder.path().join("inspector"),
            browsers: folder.path().join("browsers"),
        };
        let timing = Timing {
            cancel: Duration::from_millis(500),
            exit: Duration::from_millis(500),
        };
        Self {
            inspector: Inspector::new(paths, results.clone(), timing),
            folder,
            store,
            results,
        }
    }

    fn prepare(&self, mode: &str) -> Result<Prepared> {
        self.inspector.prepare(&self.store, &id("p1"), &id(mode))
    }

    fn planned(&self, mode: &str) -> Box<Planned> {
        match self.prepare(mode).unwrap() {
            Prepared::Planned(planned) => planned,
            _ => panic!("계획을 받지 못했습니다"),
        }
    }

    fn run(&self, mode: &str) -> Ended {
        self.planned(mode)
            .confirm_for_development()
            .run(Password::new(SECRET.into()), &mut |_| {})
            .unwrap()
    }

    fn target(&self, mode: &str) -> Target {
        Target {
            workspace_id: id("w1"),
            project_id: id("p1"),
            scenario_id: id(mode),
        }
    }

    fn pids(&self) -> Vec<String> {
        fs::read_to_string(self.folder.path().join("browsers/pids"))
            .unwrap()
            .split(' ')
            .map(str::to_owned)
            .collect()
    }

    /// 검수가 끝나면 프로세스와 임시 폴더가 남지 않고, 다음 검수를 시작할 수 있다.
    fn assert_clean(&self) {
        for pid in self.pids() {
            assert_gone(&pid);
        }
        let temporary = self.folder.path().join("data/inspection-tmp");
        assert_eq!(fs::read_dir(temporary).unwrap().count(), 0);
        drop(self.planned("anonymous"));
    }

    fn assert_nothing_saved(&self, mode: &str) {
        assert!(self.results.list(&self.target(mode)).unwrap().is_empty());
    }
}

#[test]
fn finishes_with_progress_in_order_and_keeps_the_result() {
    let fixture = Fixture::new();
    let fonts = fixture.folder.path().join("workspace/fonts");
    fs::create_dir(&fonts).unwrap();
    let font = &crate::spec_files::sample_font();
    fs::write(fonts.join("body.ttf"), font).unwrap();

    let planned = fixture.planned("finish");
    assert_eq!(planned.account().unwrap().role_id, id("admin"));
    assert_eq!(planned.plan()["approval"]["mode"], "finish");
    // 고정한 뒤에 글꼴이 바뀌어도 검수기는 처음 내용을 읽는다.
    fs::write(fonts.join("body.ttf"), "changed").unwrap();
    let mut phases = Vec::new();
    let ended = planned
        .confirm_for_development()
        .run(Password::new(SECRET.into()), &mut |progress| {
            phases.push(progress["phase"].as_str().unwrap().to_owned());
        })
        .unwrap();

    assert_eq!(phases, ["opening", "comparing"]);
    let Ended::Finished { run, folder } = ended else {
        panic!("끝나지 않았습니다: {ended:?}");
    };
    let target = fixture.target("finish");
    assert_eq!(folder, fixture.results.run_folder(&target, &run.id));
    assert_eq!(fixture.results.list(&target).unwrap()[0].id, run.id);
    let result = fixture.results.read(&target, &run.id).unwrap();
    assert_eq!(
        result["run"],
        json!({
            "type": "run",
            "password": SECRET,
            "allowedOrigins": ["http://localhost:3000", "http://127.0.0.1:4000"],
        })
    );
    let prepare = &result["prepare"];
    assert_eq!(prepare["projectId"], "p1");
    let kinds: Vec<&Value> = prepare["files"]
        .as_array()
        .unwrap()
        .iter()
        .map(|file| &file["ref"]["kind"])
        .collect();
    assert_eq!(kinds, ["workspace", "project", "page"]);
    assert_eq!(
        prepare["unreadable"],
        json!([{ "path": "projects/a/pages/broken.json", "reason": "invalidJson" }])
    );
    assert_eq!(prepare["fonts"][0]["name"], "Sample");
    assert_eq!(prepare["fonts"][0]["fileName"], "body.ttf");
    assert_eq!(
        prepare["fonts"][0]["hash"],
        crate::spec_files::hash_of(font)
    );
    assert_eq!(prepare["projects"], json!([{ "folder": "a", "id": "p1" }]));
    let decoded = result["fontTexts"][0].as_str().unwrap();
    assert_eq!(decoded.len(), font.len().div_ceil(3) * 4);
    fixture.assert_clean();
}

#[test]
fn passes_a_refusal_through() {
    let fixture = Fixture::new();
    let Prepared::Refused(refusal) = fixture.prepare("refuse").unwrap() else {
        panic!("거절되지 않았습니다");
    };
    assert_eq!(refusal["missingFonts"], json!(["X"]));
    fixture.assert_clean();
}

#[test]
fn keeps_no_result_of_a_run_refused_after_confirmation() {
    let fixture = Fixture::new();
    let ended = fixture.run("laterefuse");
    let Ended::Refused(refusal) = ended else {
        panic!("거절되지 않았습니다: {ended:?}");
    };
    assert_eq!(refusal["missingFonts"], json!(["Y"]));
    fixture.assert_nothing_saved("laterefuse");
    fixture.assert_clean();
}

#[test]
fn sends_no_password_without_an_account() {
    let fixture = Fixture::new();
    let ended = fixture.run("anonymous");
    let Ended::Finished { run, .. } = ended else {
        panic!("끝나지 않았습니다: {ended:?}");
    };
    let target = fixture.target("anonymous");
    let result = fixture.results.read(&target, &run.id).unwrap();
    assert_eq!(result["run"]["password"], Value::Null);
}

#[test]
fn does_not_run_without_the_password_of_the_account() {
    let fixture = Fixture::new();
    let outcome = fixture
        .planned("finish")
        .confirm_for_development()
        .run(None, &mut |_| {});
    assert!(matches!(outcome, Err(AppError::PasswordMissing)));
    fixture.assert_nothing_saved("finish");
    fixture.assert_clean();
}

/// 첫 진행을 받은 뒤 다른 스레드에서 취소한다.
fn cancel_while_running(fixture: &Fixture, mode: &str) -> Ended {
    let inspector = fixture.inspector.clone();
    fixture
        .planned(mode)
        .confirm_for_development()
        .run(Password::new(SECRET.into()), &mut |_| {
            let inspector = inspector.clone();
            thread::spawn(move || inspector.cancel());
        })
        .unwrap()
}

#[test]
fn keeps_the_partial_result_of_a_canceled_run_out_of_history() {
    let fixture = Fixture::new();
    let ended = cancel_while_running(&fixture, "cancel");
    let Ended::Canceled { result } = ended else {
        panic!("취소되지 않았습니다: {ended:?}");
    };
    assert_eq!(result, Some(json!({ "pages": 1 })));
    fixture.assert_nothing_saved("cancel");
    fixture.assert_clean();
}

#[test]
fn kills_an_inspector_that_does_not_answer_a_cancel() {
    let fixture = Fixture::new();
    let started = Instant::now();
    let ended = cancel_while_running(&fixture, "stuck");
    assert!(
        matches!(ended, Ended::Canceled { result: None }),
        "{ended:?}"
    );
    assert!(started.elapsed() >= Duration::from_millis(500));
    fixture.assert_nothing_saved("stuck");
    fixture.assert_clean();
}

#[test]
fn cancels_while_preparing_and_while_waiting_for_confirmation() {
    let fixture = Fixture::new();
    let inspector = fixture.inspector.clone();
    // 검수기가 켜진 뒤, 계획을 답하지 않는 동안 취소한다.
    let pids = fixture.folder.path().join("browsers/pids");
    let canceling = thread::spawn(move || {
        while !pids.exists() {
            thread::sleep(Duration::from_millis(10));
        }
        inspector.cancel();
    });
    let prepared = fixture.prepare("silent").unwrap();
    assert!(matches!(prepared, Prepared::Ended(Ended::Canceled { .. })));
    canceling.join().unwrap();
    drop(prepared);
    fixture.assert_clean();

    let planned = fixture.planned("finish");
    fixture.inspector.cancel();
    let ended = planned
        .confirm_for_development()
        .run(Password::new(SECRET.into()), &mut |_| {
            panic!("run을 보냈습니다")
        })
        .unwrap();
    assert!(matches!(ended, Ended::Canceled { .. }), "{ended:?}");
    fixture.assert_nothing_saved("finish");
}

#[test]
fn reports_an_interrupted_run_without_the_password() {
    for mode in ["crash", "garbage", "failed", "noresult"] {
        let fixture = Fixture::new();
        let ended = fixture.run(mode);
        let Ended::Interrupted { reason } = &ended else {
            panic!("{mode}: 중단되지 않았습니다: {ended:?}");
        };
        assert!(!reason.contains(SECRET), "{mode}: {reason}");
        if mode == "failed" {
            assert_eq!(reason, "fill(\"••••\") timed out");
        }
        fixture.assert_nothing_saved(mode);
        fixture.assert_clean();
    }
    let password = Password::new(SECRET.into()).unwrap();
    assert!(!format!("{password:?}").contains(SECRET));
}

#[test]
fn inspects_one_at_a_time_and_dropping_one_ends_its_processes() {
    let fixture = Fixture::new();
    let planned = fixture.planned("stuck");
    assert!(matches!(
        fixture.prepare("finish"),
        Err(AppError::InspectorBusy)
    ));
    let pids = fixture.pids();
    assert!(pids.iter().all(|pid| alive(pid)));
    drop(planned);
    for pid in pids {
        assert_gone(&pid);
    }
    fixture.assert_clean();
}

#[test]
fn shutting_down_ends_the_processes() {
    let fixture = Fixture::new();
    let planned = fixture.planned("stuck");
    fixture.inspector.shutdown();
    for pid in fixture.pids() {
        assert_gone(&pid);
    }
    drop(planned);
}

#[test]
fn refuses_origins_outside_this_machine() {
    let fixture = Fixture::new();
    let Err(error) = fixture.prepare("remote") else {
        panic!("거절되지 않았습니다");
    };
    assert!(matches!(error, AppError::NotLocalOrigin(host) if host == "example.com"));
    fixture.assert_clean();
}

#[test]
fn reads_the_host_of_an_origin_the_way_a_browser_does() {
    let allows = |origin: &str| require_local(&[origin.to_owned()]).is_ok();
    for origin in [
        "http://localhost:3000",
        "https://127.0.0.1",
        "http://LOCALHOST:80",
    ] {
        assert!(allows(origin), "{origin}");
    }
    for origin in [
        "http://localhost@example.com",
        "http://localhost.example.com",
        "http://127.0.0.1.example.com",
        "http://[::1]:3000",
        "localhost:3000",
    ] {
        assert!(!allows(origin), "{origin}");
    }
}

fn output(folder: &Path, marker: u32) -> PathBuf {
    let output = folder.join("output");
    fs::create_dir(&output).unwrap();
    fs::write(output.join("result.json"), marker.to_string()).unwrap();
    output
}

#[test]
fn keeps_the_five_latest_results_of_each_scenario() {
    let fixture = Fixture::new();
    let results = &fixture.results;
    let target = fixture.target("s1");
    let other = fixture.target("s2");
    for (target, marker) in [(&other, 100)]
        .into_iter()
        .chain((0..7).map(|marker| (&target, marker)))
    {
        let work = results.work_dir().unwrap();
        fs::remove_dir(work.output()).unwrap();
        results
            .save(target, &output(work.output().parent().unwrap(), marker))
            .unwrap();
    }
    let kept: Vec<Value> = results
        .list(&target)
        .unwrap()
        .iter()
        .map(|run| results.read(&target, &run.id).unwrap())
        .collect();
    assert_eq!(kept, [6, 5, 4, 3, 2].map(Value::from));
    assert_eq!(results.list(&other).unwrap().len(), 1);

    let scenario_folder = results.run_folder(&target, &id("x"));
    assert_eq!(
        fs::read_dir(scenario_folder.parent().unwrap())
            .unwrap()
            .count(),
        5
    );

    results.remove(&Scope::Scenario(&target)).unwrap();
    assert!(results.list(&target).unwrap().is_empty());
    assert_eq!(results.list(&other).unwrap().len(), 1);
    results
        .remove(&Scope::Project(&id("w1"), &id("p1")))
        .unwrap();
    assert!(results.list(&other).unwrap().is_empty());
    results.remove(&Scope::Workspace(&id("w1"))).unwrap();
    // 없는 것을 지워도 된다.
    results.remove(&Scope::Workspace(&id("w1"))).unwrap();
}

#[test]
fn shows_no_half_moved_result_and_removes_leftovers_of_a_stopped_app() {
    let fixture = Fixture::new();
    let results = &fixture.results;
    let target = fixture.target("s1");
    let temporary = fixture.folder.path().join("data/inspection-tmp");

    // 옮기기 전에 멈춘 검수: 임시 폴더와 잠기지 않은 잠금 파일이 남는다.
    fs::create_dir_all(temporary.join("dead")).unwrap();
    output(&temporary.join("dead"), 1);
    fs::write(temporary.join("dead.lock"), "").unwrap();
    // 결과 파일이 없는 폴더.
    let partial = results.run_folder(&target, &id("1700000000000abc"));
    fs::create_dir_all(&partial).unwrap();
    let running = results.work_dir().unwrap();

    results.remove_leftovers();

    assert!(results.list(&target).unwrap().is_empty());
    assert!(!temporary.join("dead").exists());
    assert!(!temporary.join("dead.lock").exists());
    assert!(running.output().is_dir(), "검수 중인 폴더를 지웠습니다");

    // 결과 파일이 없으면 옮기지 않는다.
    assert!(results.save(&target, &running.output()).is_err());
    assert!(results.list(&target).unwrap().is_empty());
}

fn fake_browsers(folder: &Path, mode: &str) -> Browsers {
    let playwright = folder.join("inspector/node_modules/playwright-core");
    let browsers = folder.join("browsers");
    fs::create_dir_all(&playwright).unwrap();
    fs::create_dir_all(&browsers).unwrap();
    fs::write(
        playwright.join("browsers.json"),
        r#"{"browsers":[{"name":"chromium-headless-shell","revision":"7"}]}"#,
    )
    .unwrap();
    fs::write(
        playwright.join("cli.js"),
        include_str!("tests/fake-playwright.cjs"),
    )
    .unwrap();
    fs::write(browsers.join("mode"), mode).unwrap();
    Browsers::new(InspectorPaths {
        node: node(),
        root: folder.join("inspector"),
        browsers,
    })
}

#[test]
fn downloads_the_browser_with_the_received_size() {
    let folder = TempDir::new().unwrap();
    let browsers = fake_browsers(folder.path(), "ok");
    assert!(!browsers.is_installed().unwrap());
    let mut received = Vec::new();
    let outcome = browsers
        .download(&mut |progress| {
            assert_eq!(progress.name, "Chrome Headless Shell 1.0");
            assert_eq!(progress.total, 2 * 1024 * 1024);
            received.push(progress.received);
        })
        .unwrap();
    assert_eq!(outcome, Download::Done);
    assert!(browsers.is_installed().unwrap());
    assert!(received.contains(&100_000), "{received:?}");
    assert_eq!(received.last(), Some(&(2 * 1024 * 1024)));
    assert!(!folder.path().join("browsers/.download").exists());
}

#[test]
fn cancels_a_download_and_can_start_over() {
    let folder = TempDir::new().unwrap();
    let browsers = fake_browsers(folder.path(), "hang");
    let canceler = browsers.clone();
    let outcome = browsers
        .download(&mut |_| {
            assert!(matches!(
                canceler.download(&mut |_| {}),
                Err(AppError::BrowserDownloadBusy)
            ));
            canceler.cancel();
        })
        .unwrap();
    assert_eq!(outcome, Download::Canceled);
    assert!(!browsers.is_installed().unwrap());
    let data = folder.path().join("browsers");
    assert_gone(&fs::read_to_string(data.join("pid")).unwrap());
    // 죽이지 않고 스스로 끝나게 해 잠금을 지우게 한다.
    assert!(!data.join("lock").exists());
    assert!(!data.join(".download").exists());

    fs::write(data.join("mode"), "ok").unwrap();
    assert_eq!(browsers.download(&mut |_| {}).unwrap(), Download::Done);
}

#[test]
fn reports_why_a_download_failed() {
    for (mode, expected) in [
        ("fail", "connect ECONNREFUSED 127.0.0.1:1"),
        ("denied", "EACCES: permission denied, mkdir 'browsers'"),
    ] {
        let folder = TempDir::new().unwrap();
        let browsers = fake_browsers(folder.path(), mode);
        let Err(AppError::BrowserDownload(reason)) = browsers.download(&mut |_| {}) else {
            panic!("실패하지 않았습니다");
        };
        assert_eq!(reason, expected);
        assert!(!browsers.is_installed().unwrap());
    }
}

/// 함께 넣은 playwright-core의 버전 목록을 읽을 수 있어야 한다.
#[test]
fn reads_the_version_list_of_the_bundled_playwright() {
    let folder = TempDir::new().unwrap();
    let browsers = Browsers::new(InspectorPaths {
        node: node(),
        root: Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/inspector"),
        browsers: folder.path().to_path_buf(),
    });
    assert!(!browsers.is_installed().unwrap());
}
