//! 검수기의 Node로 띄운 프로세스. 표준 입출력을 다른 스레드에서 읽고 써서, 상대가 읽지 않거나
//! 답하지 않아도 부른 쪽이 멈추지 않는다.

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::mpsc::{Sender, channel};
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
#[cfg(debug_assertions)]
use tauri::{AppHandle, Manager};

use crate::error::{AppError, Result};

/// 앱에 함께 넣은 검수기 파일과 Chromium을 받는 폴더의 위치.
#[derive(Debug, Clone)]
pub struct InspectorPaths {
    pub node: PathBuf,
    pub root: PathBuf,
    pub browsers: PathBuf,
}

impl InspectorPaths {
    #[cfg(debug_assertions)]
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

    pub fn playwright(&self) -> PathBuf {
        self.root.join("node_modules/playwright-core")
    }

    /// 검수기의 Node를 실행하는 명령. 사용자의 환경 변수는 넘기지 않는다.
    pub fn node_command(&self) -> Command {
        let mut command = Command::new(&self.node);
        command
            .env_clear()
            .env("PLAYWRIGHT_BROWSERS_PATH", &self.browsers);
        for name in ["HOME", "TMPDIR"] {
            if let Some(value) = std::env::var_os(name) {
                command.env(name, value);
            }
        }
        command
    }

    /// 검수기를 실행하는 명령.
    pub fn inspector_command(&self) -> Command {
        let mut command = self.node_command();
        command.arg(self.root.join(Path::new("main.mjs")));
        command
    }
}

/// 프로세스가 적은 것.
pub enum Output {
    Line(Vec<u8>),
    /// 명령에서 표준 오류를 파이프로 받게 했을 때만 온다.
    ErrorLine(Vec<u8>),
    /// 표준 출력이 닫혔다.
    Closed,
}

/// 실행 중인 프로세스. 버리면 함께 띄운 프로세스까지 끝낸다.
pub struct Process {
    child: Mutex<Option<Child>>,
    input: Mutex<Option<Sender<Vec<u8>>>>,
    grace: Duration,
}

impl Process {
    /// `sink`는 읽는 스레드에서 불린다. `grace`는 입력을 닫은 뒤 스스로 끝나기를 기다리는
    /// 시간이다.
    pub fn spawn(
        mut command: Command,
        grace: Duration,
        sink: impl Fn(Output) + Clone + Send + 'static,
    ) -> Result<Self> {
        command.stdin(Stdio::piped()).stdout(Stdio::piped());
        #[cfg(unix)]
        std::os::unix::process::CommandExt::process_group(&mut command, 0);
        let mut child = command
            .spawn()
            .map_err(|error| AppError::InspectorStart(error.to_string()))?;
        let (Some(mut stdin), Some(stdout)) = (child.stdin.take(), child.stdout.take()) else {
            return Err(AppError::InspectorStart(
                "표준 입출력을 열지 못했습니다".into(),
            ));
        };
        if let Some(stderr) = child.stderr.take() {
            let sink = sink.clone();
            thread::spawn(move || read_lines(stderr, |line| sink(Output::ErrorLine(line))));
        }
        thread::spawn(move || {
            read_lines(stdout, |line| sink(Output::Line(line)));
            sink(Output::Closed);
        });
        let (input, lines) = channel::<Vec<u8>>();
        thread::spawn(move || {
            for line in lines {
                // 상대가 끝났으면 쓰지 못한다. 그 사실은 표준 출력이 닫히는 것으로 알린다.
                if stdin.write_all(&line).is_err() {
                    break;
                }
            }
        });
        Ok(Self {
            child: Mutex::new(Some(child)),
            input: Mutex::new(Some(input)),
            grace,
        })
    }

    /// 한 줄에 JSON 하나를 보낸다. 기다리지 않는다.
    pub fn send(&self, request: &impl Serialize) -> Result<()> {
        let mut line = serde_json::to_vec(request)?;
        line.push(b'\n');
        let input = self.input.lock().unwrap_or_else(PoisonError::into_inner);
        input
            .as_ref()
            .and_then(|input| input.send(line).ok())
            .ok_or(AppError::InspectorStopped)
    }

    /// 입력을 닫아 스스로 끝날 시간을 주고, 남아 있으면 끝낸다. 처음 부른 곳만 종료 상태를
    /// 받는다.
    pub fn stop(&self) -> Option<ExitStatus> {
        *self.input.lock().unwrap_or_else(PoisonError::into_inner) = None;
        // 끝내는 동안 잠금을 잡아, 같이 부른 쪽도 끝난 뒤에 돌아가게 한다.
        let mut guard = self.child.lock().unwrap_or_else(PoisonError::into_inner);
        let mut child = guard.take()?;
        let deadline = Instant::now() + self.grace;
        let mut status = child.try_wait().ok().flatten();
        while status.is_none() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
            status = child.try_wait().ok().flatten();
        }
        kill_group(child.id());
        if status.is_none() {
            // 이미 끝난 프로세스면 실패해도 된다.
            let _ = child.kill();
            status = child.wait().ok();
        }
        status
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        self.stop();
    }
}

/// 프로세스가 띄우고 남긴 것까지 끝낸다. 남은 것이 없으면 실패하며, 그래도 된다.
#[cfg(unix)]
fn kill_group(leader: u32) {
    let _ = Command::new("/bin/kill")
        .args(["-KILL", "--", &format!("-{leader}")])
        .stderr(Stdio::null())
        .status();
}

#[cfg(not(unix))]
fn kill_group(_leader: u32) {}

fn read_lines(source: impl Read, mut found: impl FnMut(Vec<u8>)) {
    let mut source = BufReader::new(source);
    loop {
        let mut line = Vec::new();
        match source.read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) => found(line),
        }
    }
}
