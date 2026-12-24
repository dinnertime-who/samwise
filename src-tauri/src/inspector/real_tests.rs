//! 진짜 검수기로 Rust부터 이어서 돈다. `resources/inspector`는 `pnpm build:inspector`가 만든다.
//!
//! 계획만 만드는 '실행 전 확인'은 보통의 `cargo test`에 든다. Chromium을 띄우는 '전체 검수'는
//! `PLAYWRIGHT_BROWSERS_PATH`를 주고 `cargo test -- --ignored`로 돌린다.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::Arc;
use std::sync::mpsc::{Receiver, channel};
use std::time::Duration;

use serde_json::{Value, json};
use tempfile::TempDir;

use super::browser::Browsers;
use super::process::InspectorPaths;
use super::results::Results;
use super::run::{Inspector, Prepared, Timing};
use super::runner::{Block, InspectionState, Parts, Runner};
use crate::cleanup::Cleanup;
use crate::error::AppError;
use crate::run_approval::{Approvals, Check};
use crate::secrets::commands::register;
use crate::secrets::{MemoryStore, Password, SecretStore};
use crate::spec_files::{Id, SpecStore};

const PASSWORD: &str = "Test-pass 9&=!";
const ACCOUNT: &str = "demo@example.com";

fn id(value: &str) -> Id {
    Id::new(value).unwrap()
}

fn manifest(path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(path)
}

fn paths(browsers: PathBuf) -> InspectorPaths {
    InspectorPaths {
        node: manifest(&format!(
            "binaries/inspector-node-{}{}",
            env!("TAURI_ENV_TARGET_TRIPLE"),
            std::env::consts::EXE_SUFFIX
        )),
        root: manifest("resources/inspector"),
        browsers,
    }
}

fn copy_folder(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_folder(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

/// 로그인 사이트의 워크스페이스를 복사한 것.
struct Workspace {
    folder: TempDir,
    store: Arc<SpecStore>,
}

impl Workspace {
    fn new() -> Self {
        let folder = TempDir::new().unwrap();
        let root = folder.path().join("workspace");
        copy_folder(&manifest("../inspector/test/workspace"), &root);
        let store = SpecStore::new(|_| panic!("지우지 않습니다"));
        store.open(&root).unwrap();
        Self {
            folder,
            store: Arc::new(store),
        }
    }

    /// `file`은 `project.json`이나 `pages/login.json`처럼 프로젝트 폴더 기준이다.
    fn edit(&self, file: &str, change: impl FnOnce(&mut Value)) {
        let path = self
            .folder
            .path()
            .join("workspace/projects/demo")
            .join(file);
        let mut document: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        change(&mut document);
        fs::write(path, serde_json::to_vec_pretty(&document).unwrap()).unwrap();
    }
}

mod approval {
    use super::*;

    /// 지금 저장된 명세의 계획을 지난 확인 기록과 비교한다. 확인이 필요하면 기억한다.
    fn needs_confirmation(workspace: &Workspace, inspector: &Inspector, scenario: &str) -> bool {
        let prepared = inspector
            .prepare(&workspace.store, &id("demo"), &id(scenario))
            .unwrap();
        let Prepared::Planned(planned) = prepared else {
            panic!("{scenario}: 계획을 받지 못했습니다");
        };
        let approvals = Approvals::new(workspace.folder.path());
        let record = planned.record().unwrap();
        match approvals.check(planned.key(), &record.approval) {
            Check::Same(_) => false,
            Check::Changed(_) => {
                approvals.accept(planned.key(), &record).unwrap();
                true
            }
        }
    }

    fn inspector(workspace: &Workspace) -> Inspector {
        let data = workspace.folder.path();
        Inspector::new(
            paths(data.join("browsers")),
            Results::new(data),
            Timing::default(),
        )
    }

    type Change = fn(&Workspace);

    #[test]
    fn asks_again_when_something_that_runs_changes() {
        let changes: [(&str, Change); 9] = [
            ("행동", |w| {
                w.edit("scenarios/wrongpassword.json", |d| {
                    d["connections"][0]["actions"]
                        .as_array_mut()
                        .unwrap()
                        .remove(2);
                });
            }),
            ("입력값", |w| {
                w.edit("scenarios/wrongpassword.json", |d| {
                    d["connections"][0]["actions"][0]["value"] =
                        json!({ "type": "text", "text": ACCOUNT });
                });
            }),
            ("기대 결과", |w| {
                w.edit("scenarios/wrongpassword.json", |d| {
                    d["steps"][1]["expectations"][0]["text"] = json!("올바르지");
                });
            }),
            ("계정", |w| {
                w.edit("roles/admin.json", |d| {
                    d["accountName"] = json!("other@example.com");
                });
            }),
            ("페이지 경로", |w| {
                w.edit("pages/loginerror.json", |d| d["path"] = json!("/signin"));
            }),
            ("검수 주소", |w| {
                w.edit("project.json", |d| {
                    d["inspectionUrl"] = json!("http://localhost:4311");
                });
            }),
            ("검수 주소의 앞부분 경로", |w| {
                w.edit("project.json", |d| {
                    d["inspectionUrl"] = json!("http://localhost:4311/admin");
                });
            }),
            ("대상의 글자", |w| {
                w.edit("pages/login.json", |d| {
                    d["spec"]["elements"]["submit"]["props"]["text"] = json!("들어가기");
                });
            }),
            ("대상의 선택자", |w| {
                w.edit("pages/login.json", |d| {
                    d["elementSettings"]["submit"] = json!({ "selector": "#submit" });
                });
            }),
        ];
        let workspace = Workspace::new();
        let inspector = inspector(&workspace);
        assert!(needs_confirmation(&workspace, &inspector, "wrongpassword"));
        for (name, change) in changes {
            assert!(!needs_confirmation(&workspace, &inspector, "wrongpassword"));
            change(&workspace);
            assert!(
                needs_confirmation(&workspace, &inspector, "wrongpassword"),
                "{name}"
            );
        }
    }

    #[test]
    fn does_not_ask_again_for_positions_and_names() {
        let workspace = Workspace::new();
        let inspector = inspector(&workspace);
        assert!(needs_confirmation(&workspace, &inspector, "wrongpassword"));
        workspace.edit("scenarios/wrongpassword.json", |d| {
            d["name"] = json!("다른 이름");
            d["steps"][0]["position"] = json!({ "x": 90, "y": 40 });
        });
        workspace.edit("pages/login.json", |d| {
            d["name"] = json!("다른 이름");
            d["position"] = json!({ "x": 5, "y": 5 });
        });
        workspace.edit("roles/admin.json", |d| d["name"] = json!("다른 이름"));
        assert!(!needs_confirmation(&workspace, &inspector, "wrongpassword"));
    }

    #[test]
    fn a_new_project_address_asks_again_only_where_it_is_used() {
        let workspace = Workspace::new();
        let inspector = inspector(&workspace);
        workspace.edit("scenarios/login.json", |d| {
            d["inspectionUrl"] = json!("http://localhost:4400");
        });
        assert!(needs_confirmation(&workspace, &inspector, "login"));
        assert!(needs_confirmation(&workspace, &inspector, "wrongpassword"));
        workspace.edit("project.json", |d| {
            d["inspectionUrl"] = json!("http://localhost:4500");
        });
        assert!(!needs_confirmation(&workspace, &inspector, "login"));
        assert!(needs_confirmation(&workspace, &inspector, "wrongpassword"));
    }
}

/// `inspector/test/site`의 로그인 사이트 하나.
struct Site {
    child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    url: String,
}

impl Site {
    fn start(options: &Value) -> Self {
        const SERVE: &str = r#"
const { startSite } = await import(process.argv[1]);
const site = await startSite(JSON.parse(process.argv[2]));
console.log(site.url);
process.stdin.on("data", () => {
  console.log(JSON.stringify({ received: site.received, requests: site.requests }));
});
process.stdin.on("end", () => process.exit(0));
"#;
        let server = manifest("../inspector/test/site/server.ts");
        let mut child = Command::new(paths(PathBuf::new()).node)
            .args(["--input-type=module", "-e", SERVE])
            .arg(format!("file://{}", server.display()))
            .arg(options.to_string())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let input = child.stdin.take().unwrap();
        let mut output = BufReader::new(child.stdout.take().unwrap());
        let mut url = String::new();
        output.read_line(&mut url).unwrap();
        Self {
            child,
            input,
            output,
            url: url.trim().to_owned(),
        }
    }

    /// 받은 요청의 경로와 로그인으로 받은 비밀번호.
    fn log(&mut self) -> Value {
        writeln!(self.input).unwrap();
        let mut line = String::new();
        self.output.read_line(&mut line).unwrap();
        serde_json::from_str(&line).unwrap()
    }
}

impl Drop for Site {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// 진짜 Chromium으로 검수하는 앱 하나. 비밀번호는 메모리에 둔다.
struct App {
    workspace: Workspace,
    site: Site,
    secrets: Arc<MemoryStore>,
    runner: Arc<Runner>,
    states: Receiver<InspectionState>,
}

impl App {
    fn new(options: Value) -> Self {
        let browsers = std::env::var_os("PLAYWRIGHT_BROWSERS_PATH")
            .expect("PLAYWRIGHT_BROWSERS_PATH에 Chromium을 받은 폴더를 주세요");
        let workspace = Workspace::new();
        let site = Site::start(&options);
        workspace.edit("project.json", |d| d["inspectionUrl"] = json!(site.url));
        let data = workspace.folder.path().join("data");
        let paths = paths(browsers.into());
        let results = Results::new(&data);
        let secrets = Arc::new(MemoryStore::default());
        let (emit, states) = channel();
        let runner = Runner::new(Parts {
            inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
            browsers: Browsers::new(paths),
            results,
            approvals: Approvals::new(&data),
            store: Arc::clone(&workspace.store),
            secrets: Arc::clone(&secrets) as Arc<dyn SecretStore>,
            cleanup: Arc::new(Cleanup::new(&data)),
            emit: Box::new(move |state| {
                // 테스트가 끝난 뒤의 알림은 받을 곳이 없다.
                let _ = emit.send(state.clone());
            }),
        });
        Self {
            workspace,
            site,
            secrets,
            runner: Arc::new(runner),
            states,
        }
    }

    fn register(&self, role: &str, address: &str) {
        let key = crate::secrets::RoleKey {
            workspace_id: id("samwisee2e"),
            project_id: id("demo"),
            role_id: id(role),
        };
        let cleanup = Cleanup::new(&self.workspace.folder.path().join("data"));
        let password = Password::new(PASSWORD.into()).unwrap();
        register(self.secrets.as_ref(), &cleanup, &key, password, address).unwrap();
    }

    fn start(&self, scenario: &str) -> InspectionState {
        self.runner.start(id("demo"), id(scenario)).unwrap()
    }

    /// 시작하고, 확인 창이 뜨면 실행을 고른다.
    fn start_confirmed(&self, scenario: &str) {
        if let InspectionState::Confirming { attempt, .. } = self.start(scenario) {
            self.runner.confirm(&attempt.attempt).unwrap();
        }
    }

    fn wait<T>(&self, mut found: impl FnMut(InspectionState) -> Option<T>) -> T {
        loop {
            let state = self
                .states
                .recv_timeout(Duration::from_secs(60))
                .expect("기다리던 상태가 되지 않았습니다");
            if let Some(found) = found(state) {
                return found;
            }
        }
    }

    /// 결과를 보관한 검수의 `result.json`.
    fn finished(&self) -> Value {
        let (attempt, run) = self.wait(|state| match state {
            InspectionState::Finished { attempt, run } => Some((attempt, run)),
            InspectionState::Interrupted { reason, .. } => panic!("중단됨: {reason}"),
            InspectionState::Refused { refusal, .. } => panic!("거절됨: {refusal:?}"),
            _ => None,
        });
        self.runner
            .result(attempt.project_id, attempt.scenario_id, &run.id)
            .unwrap()
            .result
    }
}

#[test]
#[ignore = "Chromium이 필요합니다"]
fn runs_only_what_was_confirmed_with_the_password_of_the_registered_origin() {
    let mut app = App::new(json!({}));
    let url = app.site.url.clone();

    let state = app.start("login");
    assert!(
        matches!(
            &state,
            InspectionState::Blocked {
                block: Block::PasswordMissing { .. },
                ..
            }
        ),
        "{state:?}"
    );
    app.register("admin", "http://localhost:1");
    let state = app.start("login");
    let InspectionState::Blocked {
        block:
            Block::OriginMismatch {
                registered,
                requested,
                ..
            },
        ..
    } = &state
    else {
        panic!("출처가 다른데 막지 않았습니다: {state:?}");
    };
    assert_eq!(
        (registered.as_str(), requested),
        ("http://localhost:1", &url)
    );

    app.register("admin", &url);
    let InspectionState::Confirming { previous, plan, .. } = app.start("login") else {
        panic!("확인을 묻지 않았습니다");
    };
    assert!(previous.is_none());
    assert_eq!(plan.approval["url"], json!(url));
    assert!(matches!(app.runner.cancel(), InspectionState::Idle));
    assert_eq!(app.site.log()["requests"], json!([]));

    app.start_confirmed("login");
    let result = app.finished();
    assert_eq!(result["verdict"], "passed", "{result}");
    assert_eq!(app.site.log()["received"], json!([PASSWORD]));

    // 같은 것은 다시 묻지 않는다.
    let state = app.start("login");
    assert!(
        matches!(state, InspectionState::Running { .. }),
        "{state:?}"
    );
    assert_eq!(app.finished()["verdict"], "passed");
    let results = app.runner.results(id("demo"), id("login")).unwrap();
    assert_eq!(results.len(), 2);
}

#[test]
#[ignore = "Chromium이 필요합니다"]
fn the_login_preparation_uses_the_account_of_the_inspected_scenario() {
    let mut app = App::new(json!({}));
    app.workspace
        .edit("scenarios/login.json", |d| d["roleId"] = json!("other"));
    let other = json!({
        "formatVersion": 1, "id": "other", "name": "다른 권한",
        "accountName": "other@example.com",
    });
    let roles = app
        .workspace
        .folder
        .path()
        .join("workspace/projects/demo/roles");
    fs::write(roles.join("other.json"), other.to_string()).unwrap();
    app.register("admin", &app.site.url);

    app.start_confirmed("dashboard");
    let result = app.finished();
    assert_eq!(result["verdict"], "passed", "{result}");
    assert_eq!(app.site.log()["received"], json!([PASSWORD]));
}

#[test]
#[ignore = "Chromium이 필요합니다"]
fn types_no_password_on_a_page_that_moved_to_another_origin() {
    let mut other = Site::start(&json!({}));
    let app = App::new(json!({ "redirectLoginTo": format!("{}/login", other.url) }));
    app.register("admin", &app.site.url);

    app.start_confirmed("login");
    let result = app.finished();
    assert_eq!(
        result["failure"]["reason"]["kind"], "otherOrigin",
        "{result}"
    );
    assert_eq!(other.log()["received"], json!([]));
}

#[test]
#[ignore = "Chromium이 필요합니다"]
fn shows_the_pages_finished_before_a_cancel_and_nothing_outside_the_result() {
    let app = App::new(json!({ "brokenButton": true }));
    app.register("admin", &app.site.url);
    app.start_confirmed("login");
    app.wait(|state| match state {
        InspectionState::Running {
            progress: Some(progress),
            ..
        } => progress["waitingFor"]
            .as_str()
            .filter(|waiting| waiting.contains("/dashboard"))
            .map(|_| ()),
        _ => None,
    });
    app.runner.cancel();
    let has_result = app.wait(|state| match state {
        InspectionState::Canceled { has_result, .. } => Some(has_result),
        _ => None,
    });

    assert!(has_result);
    assert!(
        app.runner
            .results(id("demo"), id("login"))
            .unwrap()
            .is_empty()
    );
    let canceled = app.runner.canceled_result().unwrap().unwrap();
    assert_eq!(canceled.view.result["outcome"], "canceled");
    let image = canceled.view.result["pages"][0]["screen"]["actual"]["image"]
        .as_str()
        .unwrap();
    let prefix = canceled.view.image_base.split_once("localhost/").unwrap().1;
    let workspace = id("samwisee2e");
    let read = |path: String| app.runner.image(&workspace, &path);
    assert!(
        read(format!("{prefix}{image}"))
            .unwrap()
            .starts_with(b"\x89PNG")
    );
    assert!(read(format!("{prefix}result.json")).is_none());
    assert!(read(format!("{prefix}../output/{image}")).is_none());
    assert!(
        app.runner
            .image(&id("other"), &format!("{prefix}{image}"))
            .is_none()
    );

    // 다음 검수를 실행하면 버린다.
    app.start_confirmed("login");
    assert!(app.runner.canceled_result().unwrap().is_none());
    assert!(read(format!("{prefix}{image}")).is_none());
}

/// playwright-core가 쓰는 버전을 받은 것처럼 표시한다. 확인 창까지는 Chromium을 띄우지 않는다.
fn mark_installed(browsers: &Path) {
    let list = manifest("resources/inspector/node_modules/playwright-core/browsers.json");
    let list: Value = serde_json::from_slice(&fs::read(list).unwrap()).unwrap();
    let shell = list["browsers"]
        .as_array()
        .unwrap()
        .iter()
        .find(|browser| browser["name"] == "chromium-headless-shell")
        .unwrap();
    let revision = shell["revision"].as_str().unwrap();
    let folder = browsers.join(format!("chromium_headless_shell-{revision}"));
    fs::create_dir_all(&folder).unwrap();
    fs::write(folder.join("INSTALLATION_COMPLETE"), "").unwrap();
}

#[test]
fn waits_for_an_answer_and_nothing_else_starts_or_gets_deleted_meanwhile() {
    let workspace = Workspace::new();
    let data = workspace.folder.path().join("data");
    let paths = paths(data.join("browsers"));
    let results = Results::new(&data);
    let secrets = Arc::new(MemoryStore::default());
    let cleanup = Arc::new(Cleanup::new(&data));
    let runner = Arc::new(Runner::new(Parts {
        inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
        browsers: Browsers::new(paths),
        results,
        approvals: Approvals::new(&data),
        store: Arc::clone(&workspace.store),
        secrets: Arc::clone(&secrets) as Arc<dyn SecretStore>,
        cleanup: Arc::clone(&cleanup),
        emit: Box::new(|_| {}),
    }));
    let start = |scenario: &str| runner.start(id("demo"), id(scenario));
    let state = start("login").unwrap();
    assert!(
        matches!(
            state,
            InspectionState::Blocked {
                block: Block::BrowserMissing,
                ..
            }
        ),
        "{state:?}"
    );

    mark_installed(&data.join("browsers"));
    let key = crate::secrets::RoleKey {
        workspace_id: id("samwisee2e"),
        project_id: id("demo"),
        role_id: id("admin"),
    };
    let password = Password::new(PASSWORD.into()).unwrap();
    let address = "http://localhost:4310";
    register(secrets.as_ref(), &cleanup, &key, password, address).unwrap();
    let InspectionState::Confirming { attempt, .. } = start("login").unwrap() else {
        panic!("확인을 묻지 않았습니다");
    };

    assert!(matches!(
        start("wrongpassword"),
        Err(AppError::InspectorBusy)
    ));
    assert!(matches!(
        runner.hold(),
        Err(AppError::DeleteWhileInspecting)
    ));
    // 지난 확인 창의 답은 듣지 않는다.
    let state = runner.confirm(&id("stale")).unwrap();
    assert!(matches!(state, InspectionState::Confirming { .. }));
    // 확인 창을 보는 동안 비밀번호를 지우면 실행하지 않는다.
    secrets.delete(&key).unwrap();
    let state = runner.confirm(&attempt.attempt).unwrap();
    assert!(
        matches!(
            state,
            InspectionState::Blocked {
                block: Block::PasswordMissing { .. },
                ..
            }
        ),
        "{state:?}"
    );

    let hold = runner.hold().unwrap();
    assert!(matches!(start("login"), Err(AppError::InspectorBusy)));
    assert!(matches!(runner.state(), InspectionState::Idle));
    drop(hold);
}

/// 보관한 결과의 이미지는 그 결과 폴더 바로 아래의 PNG만 읽힌다.
#[test]
fn serves_only_images_directly_inside_a_result_folder() {
    let workspace = Workspace::new();
    let data = workspace.folder.path().join("data");
    let folder = data.join("results/w/p/s/1700000000000a");
    fs::create_dir_all(folder.join("inner")).unwrap();
    for file in ["a.png", "result.json", ".h.png", "inner/b.png", "../a.png"] {
        fs::write(folder.join(file), file).unwrap();
    }
    #[cfg(unix)]
    std::os::unix::fs::symlink(data.join("results/w/p/s/a.png"), folder.join("link.png")).unwrap();
    let paths = paths(data.join("browsers"));
    let results = Results::new(&data);
    let runner = Runner::new(Parts {
        inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
        browsers: Browsers::new(paths),
        results,
        approvals: Approvals::new(&data),
        store: Arc::clone(&workspace.store),
        secrets: Arc::new(MemoryStore::default()),
        cleanup: Arc::new(Cleanup::new(&data)),
        emit: Box::new(|_| {}),
    });
    let read = |path: &str| runner.image(&id("w"), path);
    assert_eq!(read("results/p/s/1700000000000a/a.png").unwrap(), b"a.png");
    for path in [
        "results/p/s/1700000000000a/result.json",
        "results/p/s/1700000000000a/.h.png",
        "results/p/s/1700000000000a/link.png",
        "results/p/s/1700000000000a/inner/b.png",
        "results/p/s/1700000000000a/../a.png",
        "results/p/s/../a.png",
        "results/p/s/1700000000000a/..%2Fa.png",
        "results/../s/1700000000000a/a.png",
        "results/p/s/a.png",
        "canceled/x/a.png",
    ] {
        assert!(read(path).is_none(), "{path}");
    }
}
