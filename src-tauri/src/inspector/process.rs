use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

use serde::Serialize;
use serde::de::DeserializeOwned;
use tauri::{AppHandle, Manager};

use crate::error::{AppError, Result};

/// 앱에 함께 넣은 검수기 파일의 위치.
pub struct InspectorPaths {
    node: PathBuf,
    root: PathBuf,
    browsers: PathBuf,
}

impl InspectorPaths {
    pub fn resolve(app: &AppHandle) -> Result<Self> {
        let start_error = |error: tauri::Error| AppError::InspectorStart(error.to_string());
        let app_binary = tauri::process::current_binary(&app.env())
            .map_err(|error| AppError::InspectorStart(error.to_string()))?;
        Ok(Self {
            // Tauri는 externalBin을 앱 실행 파일과 같은 폴더에 둔다.
            node: app_binary
                .with_file_name(format!("inspector-node{}", std::env::consts::EXE_SUFFIX)),
            root: app
                .path()
                .resource_dir()
                .map_err(start_error)?
                .join("inspector"),
            browsers: app
                .path()
                .app_data_dir()
                .map_err(start_error)?
                .join("browsers"),
        })
    }

    /// 검수기의 Node로 스크립트를 실행하는 명령. 사용자의 환경 변수는 넘기지 않는다.
    fn command(&self, script: &str) -> Command {
        let mut command = Command::new(&self.node);
        command
            .arg(self.root.join(script))
            .env_clear()
            .env("PLAYWRIGHT_BROWSERS_PATH", &self.browsers);
        for name in ["HOME", "TMPDIR"] {
            if let Some(value) = std::env::var_os(name) {
                command.env(name, value);
            }
        }
        command
    }

    #[cfg(debug_assertions)]
    pub fn install_browser(&self) -> Result<()> {
        let status = self
            .command("node_modules/playwright-core/cli.js")
            .args(["install", "chromium", "--only-shell"])
            .stdout(Stdio::inherit())
            .status()
            .map_err(|error| AppError::InspectorStart(error.to_string()))?;
        if status.success() {
            Ok(())
        } else {
            Err(AppError::InspectorStart(format!(
                "Chromium 내려받기 실패({status})"
            )))
        }
    }
}

/// 실행 중인 검수기. 한 줄에 JSON 하나씩 주고받고, 버리면 프로세스도 끝난다.
pub struct InspectorProcess {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

impl InspectorProcess {
    pub fn start(paths: &InspectorPaths) -> Result<Self> {
        let mut child = paths
            .command("main.mjs")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|error| AppError::InspectorStart(error.to_string()))?;
        let (Some(stdin), Some(stdout)) = (child.stdin.take(), child.stdout.take()) else {
            return Err(AppError::InspectorStart(
                "표준 입출력을 열지 못했습니다".into(),
            ));
        };
        Ok(Self {
            child,
            stdin,
            stdout: BufReader::new(stdout),
        })
    }

    pub fn send(&mut self, request: &impl Serialize) -> Result<()> {
        let mut line = serde_json::to_vec(request)?;
        line.push(b'\n');
        self.stdin
            .write_all(&line)
            .map_err(|_| AppError::InspectorStopped)
    }

    pub fn receive<T: DeserializeOwned>(&mut self) -> Result<T> {
        let mut line = String::new();
        match self.stdout.read_line(&mut line) {
            Ok(0) | Err(_) => Err(AppError::InspectorStopped),
            Ok(_) => Ok(serde_json::from_str(&line)?),
        }
    }
}

impl Drop for InspectorProcess {
    fn drop(&mut self) {
        // 이미 끝난 프로세스면 실패해도 된다.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
