//! 화면이 생기기 전에 검수를 실행하는 개발용 명령. 배포용 빌드에는 들어가지 않는다.
//!
//! 표준 출력에는 한 줄에 JSON 하나씩 적는다. 표준 입력에 `cancel` 줄을 적으면 취소한다.
//! 검수의 통과와 실패는 `result.json`에 있고, 종료 코드는 검수가 끝난 모습만 알린다.
//!
//! - `--dev-inspector-self-check`: 포장한 앱에서 Chromium을 띄울 수 있는지 확인
//! - `--dev-inspect <워크스페이스 폴더> <프로젝트 id> <시나리오 id>`: 비밀번호는 환경 변수
//!   `SAMWISE_TEST_PASSWORD`
//! - `--dev-results <워크스페이스 id> <프로젝트 id> <시나리오 id> [실행 id]`: 목록이나 결과
//! - `--dev-results-delete <워크스페이스 id> [프로젝트 id [시나리오 id]]`

use std::io::BufRead;
use std::path::Path;
use std::sync::mpsc::channel;
use std::time::Duration;

use serde_json::{Value, json};
use tauri::{AppHandle, Manager};

use super::browser::{Browsers, Download};
use super::process::{InspectorPaths, Output, Process};
use super::results::{Results, Scope, Target};
use super::run::{Ended, Inspector, Password, Prepared, Timing};
use crate::error::{AppError, Result};
use crate::spec_files::{Id, SpecStore, move_to_trash};

const PASSWORD_VARIABLE: &str = "SAMWISE_TEST_PASSWORD";

const DONE: i32 = 0;
const FAILED: i32 = 1;
const REFUSED: i32 = 2;
const CANCELED: i32 = 3;

struct DevState {
    inspector: Inspector,
    browsers: Browsers,
    results: Results,
    paths: InspectorPaths,
}

/// 앱이 쓰는 검수 상태를 등록하고 남은 임시 폴더를 지운다.
pub fn manage(app: &AppHandle) -> Result<()> {
    let paths = InspectorPaths::resolve(app)?;
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::InspectorStart(error.to_string()))?;
    let results = Results::new(&app_data);
    results.remove_leftovers();
    app.manage(DevState {
        inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
        browsers: Browsers::new(paths.clone()),
        results,
        paths,
    });
    Ok(())
}

/// 앱을 끝낼 때 검수기와 받기를 끝낸다.
pub fn shutdown(app: &AppHandle) {
    if let Some(state) = app.try_state::<DevState>() {
        state.browsers.cancel();
        state.inspector.shutdown();
    }
}

/// 실행 인자에 개발용 명령이 있으면 실행하고 앱을 끝낸다.
pub fn run_from_args(app: &AppHandle) {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let Some((command, rest)) = arguments.split_first() else {
        return;
    };
    let run: fn(&DevState, &[String]) -> Result<i32> = match command.as_str() {
        "--dev-inspector-self-check" => |state, _| self_check(state),
        "--dev-inspect" => inspect,
        "--dev-results" => show_results,
        "--dev-results-delete" => delete_results,
        _ => return,
    };
    let app = app.clone();
    let rest = rest.to_vec();
    std::thread::spawn(move || {
        let state = app.state::<DevState>();
        cancel_from_stdin(&state);
        let code = run(&state, &rest).unwrap_or_else(|error| {
            print(&json!({ "type": "error", "error": error }));
            FAILED
        });
        app.exit(code);
    });
}

fn cancel_from_stdin(state: &DevState) {
    let inspector = state.inspector.clone();
    let browsers = state.browsers.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(|line| line.ok()) {
            if line.trim() == "cancel" {
                browsers.cancel();
                inspector.cancel();
            }
        }
    });
}

fn print(message: &Value) {
    println!("{message}");
}

/// Chromium이 없으면 받는다. 취소하면 `false`.
fn ensure_browser(state: &DevState) -> Result<bool> {
    if state.browsers.is_installed()? {
        return Ok(true);
    }
    let outcome = state.browsers.download(&mut |progress| {
        print(&json!({ "type": "browser", "progress": progress }));
    })?;
    Ok(outcome == Download::Done)
}

fn self_check(state: &DevState) -> Result<i32> {
    if !ensure_browser(state)? {
        print(&json!({ "type": "canceled" }));
        return Ok(CANCELED);
    }
    let (sender, received) = channel();
    let process = Process::spawn(
        state.paths.inspector_command(),
        Duration::from_secs(2),
        move |output| {
            let _ = sender.send(output);
        },
    )?;
    process.send(&json!({ "type": "selfCheck" }))?;
    let Ok(Output::Line(line)) = received.recv() else {
        return Err(AppError::InspectorStopped);
    };
    let message: Value = serde_json::from_slice(&line)?;
    print(&message);
    Ok(if message["type"] == "selfCheckDone" {
        DONE
    } else {
        FAILED
    })
}

fn inspect(state: &DevState, arguments: &[String]) -> Result<i32> {
    let [folder, project, scenario] = arguments else {
        return usage("--dev-inspect <워크스페이스 폴더> <프로젝트 id> <시나리오 id>");
    };
    let (project, scenario) = (parse_id(project)?, parse_id(scenario)?);
    let store = SpecStore::new(move_to_trash);
    store.open(Path::new(folder))?;
    if !ensure_browser(state)? {
        print(&json!({ "type": "canceled" }));
        return Ok(CANCELED);
    }
    let planned = match state.inspector.prepare(&store, &project, &scenario)? {
        Prepared::Refused(refusal) => return Ok(report(&Ended::Refused(refusal))),
        Prepared::Ended(ended) => return Ok(report(&ended)),
        Prepared::Planned(planned) => planned,
    };
    print(&json!({
        "type": "planned",
        "plan": planned.plan(),
        "origins": planned.origins(),
        "account": planned.account(),
    }));
    let password = std::env::var(PASSWORD_VARIABLE)
        .ok()
        .and_then(Password::new);
    let ended = planned
        .confirm_for_development()
        .run(password, &mut |progress| {
            print(&json!({ "type": "progress", "progress": progress }));
        })?;
    Ok(report(&ended))
}

fn report(ended: &Ended) -> i32 {
    let (message, code) = match ended {
        Ended::Refused(refusal) => {
            let mut message = refusal.clone();
            message.insert("type".into(), "refused".into());
            (Value::Object(message), REFUSED)
        }
        Ended::Finished { run, folder } => (
            json!({ "type": "finished", "run": run, "folder": folder }),
            DONE,
        ),
        Ended::Canceled { result } => (json!({ "type": "canceled", "result": result }), CANCELED),
        Ended::Interrupted { reason } => {
            (json!({ "type": "interrupted", "reason": reason }), FAILED)
        }
    };
    print(&message);
    code
}

fn show_results(state: &DevState, arguments: &[String]) -> Result<i32> {
    let (ids, run) = match arguments {
        [workspace, project, scenario] => ([workspace, project, scenario], None),
        [workspace, project, scenario, run] => ([workspace, project, scenario], Some(run)),
        _ => return usage("--dev-results <워크스페이스> <프로젝트> <시나리오> [실행]"),
    };
    let target = target(ids)?;
    match run {
        Some(run) => print(&state.results.read(&target, &parse_id(run)?)?),
        None => {
            for run in state.results.list(&target)? {
                print(&json!(run));
            }
        }
    }
    Ok(DONE)
}

fn delete_results(state: &DevState, arguments: &[String]) -> Result<i32> {
    match arguments {
        [workspace] => state
            .results
            .remove(&Scope::Workspace(&parse_id(workspace)?))?,
        [workspace, project] => state
            .results
            .remove(&Scope::Project(&parse_id(workspace)?, &parse_id(project)?))?,
        [workspace, project, scenario] => state
            .results
            .remove(&Scope::Scenario(&target([workspace, project, scenario])?))?,
        _ => return usage("--dev-results-delete <워크스페이스> [프로젝트 [시나리오]]"),
    }
    Ok(DONE)
}

fn usage(text: &str) -> Result<i32> {
    eprintln!("사용법: {text}");
    Ok(FAILED)
}

fn parse_id(value: &str) -> Result<Id> {
    Id::new(value).ok_or_else(|| AppError::InvalidName(value.to_owned()))
}

fn target([workspace, project, scenario]: [&String; 3]) -> Result<Target> {
    Ok(Target {
        workspace_id: parse_id(workspace)?,
        project_id: parse_id(project)?,
        scenario_id: parse_id(scenario)?,
    })
}
