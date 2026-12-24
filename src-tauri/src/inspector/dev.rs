//! 화면이 생기기 전에 검수기를 실행하는 개발용 명령. 배포용 빌드에는 들어가지 않는다.

use serde_json::{Value, json};
use tauri::AppHandle;

use super::process::{InspectorPaths, InspectorProcess};
use crate::error::Result;

const SELF_CHECK: &str = "--dev-inspector-self-check";

/// 실행 인자에 개발용 명령이 있으면 실행하고 앱을 끝낸다.
pub fn run_from_args(app: &AppHandle) {
    if !std::env::args().any(|arg| arg == SELF_CHECK) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let code = match self_check(&app) {
            Ok(message) => {
                println!("{message}");
                i32::from(message["type"] != "selfCheckDone")
            }
            Err(error) => {
                eprintln!("{error}");
                1
            }
        };
        app.exit(code);
    });
}

fn self_check(app: &AppHandle) -> Result<Value> {
    let paths = InspectorPaths::resolve(app)?;
    paths.install_browser()?;
    let mut inspector = InspectorProcess::start(&paths)?;
    inspector.send(&json!({ "type": "selfCheck" }))?;
    inspector.receive()
}
