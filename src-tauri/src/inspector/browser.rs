//! Chromium(headless shell)을 받는다. 검수와 다른 프로세스에서 playwright-core의 `install`을
//! 실행한다.
//!
//! 받은 것은 `INSTALLATION_COMPLETE` 파일이 있어야 있는 것으로 본다. playwright가 압축을 다 푼
//! 뒤에 만든다.

use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{RecvTimeoutError, channel};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use super::process::{InspectorPaths, Output, Process};
use crate::error::{AppError, Result};

const SHELL: &str = "chromium-headless-shell";
const INSTALLED: &str = "INSTALLATION_COMPLETE";
/// 받는 중인 압축 파일을 두는 폴더. 받을 때마다 비운다.
const DOWNLOADS: &str = ".download";
const TICK: Duration = Duration::from_millis(100);

/// `playwright-core install`을 실행하되, 표준 입력이 닫히면 끝낸다. 앱이 갑자기 꺼져도 받기가
/// 남지 않고, `process.exit`로 끝내야 playwright가 잠금 폴더를 지운다.
const INSTALL: &str = r#"
process.stdin.on("end", () => process.exit(130)).resume();
process.stdin.unref();
require(process.argv[1]);
"#;

/// 받는 중인 압축 파일 하나의 진행. `name`이 바뀌면 다음 파일이다.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DownloadProgress {
    pub name: String,
    pub received: u64,
    pub total: u64,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Download {
    Done,
    Canceled,
}

/// 앱에 하나만 두어 한 번에 하나만 받는다.
#[derive(Clone)]
pub struct Browsers {
    paths: InspectorPaths,
    /// 받는 중이면 그 취소 표시.
    active: Arc<Mutex<Option<Arc<AtomicBool>>>>,
}

impl Browsers {
    pub fn new(paths: InspectorPaths) -> Self {
        Self {
            paths,
            active: Arc::default(),
        }
    }

    fn active(&self) -> MutexGuard<'_, Option<Arc<AtomicBool>>> {
        self.active.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// 함께 넣은 playwright-core가 쓰는 버전이 있는지 본다.
    pub fn is_installed(&self) -> Result<bool> {
        let path = self.paths.playwright().join("browsers.json");
        let text = fs::read(&path).map_err(|error| AppError::read_failed(&path, error))?;
        let list: Value =
            serde_json::from_slice(&text).map_err(|error| AppError::read_failed(&path, error))?;
        let revision = list["browsers"]
            .as_array()
            .and_then(|browsers| browsers.iter().find(|browser| browser["name"] == SHELL))
            .and_then(|browser| browser["revision"].as_str())
            .ok_or_else(|| AppError::read_failed(&path, "Chromium 버전이 없습니다"))?;
        let folder = format!("{}-{revision}", SHELL.replace('-', "_"));
        Ok(self.paths.browsers.join(folder).join(INSTALLED).is_file())
    }

    /// 받는 중이 아니면 아무 일도 없다.
    pub fn cancel(&self) {
        if let Some(canceled) = self.active().as_ref() {
            canceled.store(true, Ordering::Relaxed);
        }
    }

    /// 받는 자리를 잡는다. 이때부터 `cancel`이 듣는다.
    fn claim(&self) -> Result<Arc<AtomicBool>> {
        let mut active = self.active();
        if active.is_some() {
            return Err(AppError::BrowserDownloadBusy);
        }
        let canceled = Arc::new(AtomicBool::new(false));
        *active = Some(Arc::clone(&canceled));
        Ok(canceled)
    }

    /// 없는 것을 받는다. 끊기거나 취소하면 다음에 처음부터 받는다.
    #[cfg(test)]
    pub fn download(&self, on_progress: &mut dyn FnMut(&DownloadProgress)) -> Result<Download> {
        let canceled = self.claim()?;
        self.fetch(&canceled, on_progress)
    }

    fn fetch(
        &self,
        canceled: &AtomicBool,
        on_progress: &mut dyn FnMut(&DownloadProgress),
    ) -> Result<Download> {
        let temporary = self.paths.browsers.join(DOWNLOADS);
        let result = self.install(&temporary, canceled, on_progress);
        // 남으면 다음에 받기 전에 지운다.
        let _ = fs::remove_dir_all(&temporary);
        *self.active() = None;
        result
    }

    fn install(
        &self,
        temporary: &Path,
        canceled: &AtomicBool,
        on_progress: &mut dyn FnMut(&DownloadProgress),
    ) -> Result<Download> {
        let _ = fs::remove_dir_all(temporary);
        fs::create_dir_all(temporary).map_err(|error| AppError::write_failed(temporary, error))?;
        let mut command = self.paths.node_command();
        command
            .args(["-e", INSTALL])
            .arg(self.paths.playwright().join("cli.js"))
            .args(["install", "chromium", "--only-shell"])
            .env("TMPDIR", temporary)
            .stderr(std::process::Stdio::piped());
        let (sender, received) = channel();
        let process = Process::spawn(command, Duration::from_secs(3), move |output| {
            let _ = sender.send(output);
        })?;
        let mut current: Option<DownloadProgress> = None;
        let mut reported = None;
        let mut name = String::new();
        // 받는 프로세스의 원인은 표준 오류에, 설치를 그만둔 이유는 표준 출력에 적힌다.
        let mut errors = Vec::new();
        let mut reports = Vec::new();
        loop {
            match received.recv_timeout(TICK) {
                Ok(Output::Line(line)) => {
                    let line = String::from_utf8_lossy(&line);
                    if line.starts_with("Error: ") {
                        reports.push(line.trim().to_owned());
                    } else if let Some(title) = line.strip_prefix("Downloading ") {
                        title
                            .split(" (")
                            .next()
                            .unwrap_or(title)
                            .trim()
                            .clone_into(&mut name);
                        current = None;
                    } else if let Some((percent, total)) = parse_progress(&line) {
                        current = Some(DownloadProgress {
                            name: name.clone(),
                            received: total * percent / 100,
                            total,
                        });
                    }
                }
                Ok(Output::ErrorLine(line)) => {
                    errors.push(String::from_utf8_lossy(&line).trim().to_owned());
                }
                Ok(Output::Closed) | Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }
            if canceled.load(Ordering::Relaxed) {
                process.stop();
                return Ok(Download::Canceled);
            }
            // playwright의 출력은 10%마다라, 그 사이의 받은 크기는 압축 파일의 크기로 본다.
            if let Some(progress) = &mut current {
                progress.received = progress
                    .received
                    .max(downloaded_bytes(temporary).min(progress.total));
                if reported.as_ref() != Some(progress) {
                    on_progress(progress);
                    reported = Some(progress.clone());
                }
            }
        }
        let status = process.stop();
        if status.is_some_and(|status| status.success()) && self.is_installed()? {
            Ok(Download::Done)
        } else {
            Err(AppError::BrowserDownload(failure_reason(&errors, &reports)))
        }
    }
}

/// 화면이 보는 Chromium.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum ChromiumState {
    Missing,
    /// 압축 파일을 받기 시작하기 전에는 `progress`가 없다.
    Downloading {
        progress: Option<DownloadProgress>,
    },
    Installed,
    Failed {
        message: String,
    },
}

type Listener = Box<dyn Fn(&ChromiumState) + Send + Sync>;

/// 받기 한 번을 다른 스레드에서 돌리고 그 상태를 기억해, 화면을 다시 불러와도 이어 보인다.
pub struct Chromium {
    browsers: Browsers,
    /// 받는 중이거나 마지막 받기가 실패했으면 그 상태.
    last: Mutex<Option<ChromiumState>>,
    emit: Listener,
}

impl Chromium {
    pub fn new(browsers: Browsers, emit: Listener) -> Self {
        Self {
            browsers,
            last: Mutex::new(None),
            emit,
        }
    }

    fn last(&self) -> MutexGuard<'_, Option<ChromiumState>> {
        self.last.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn resolve(&self, last: Option<&ChromiumState>) -> Result<ChromiumState> {
        if let Some(downloading @ ChromiumState::Downloading { .. }) = last {
            return Ok(downloading.clone());
        }
        Ok(if self.browsers.is_installed()? {
            ChromiumState::Installed
        } else {
            last.cloned().unwrap_or(ChromiumState::Missing)
        })
    }

    pub fn state(&self) -> Result<ChromiumState> {
        self.resolve(self.last().as_ref())
    }

    fn set(&self, next: Option<ChromiumState>) {
        let mut last = self.last();
        *last = next;
        match self.resolve(last.as_ref()) {
            Ok(state) => (self.emit)(&state),
            Err(error) => eprintln!("{error}"),
        }
    }

    /// 받기 시작하고 바로 돌아온다. 있거나 받는 중이면 아무 일도 없다.
    pub fn download(self: &Arc<Self>) -> Result<ChromiumState> {
        if self.browsers.is_installed()? {
            return Ok(ChromiumState::Installed);
        }
        let canceled = match self.browsers.claim() {
            Ok(canceled) => canceled,
            Err(AppError::BrowserDownloadBusy) => return self.state(),
            Err(error) => return Err(error),
        };
        let started = ChromiumState::Downloading { progress: None };
        self.set(Some(started.clone()));
        let chromium = Arc::clone(self);
        std::thread::spawn(move || {
            let outcome = chromium.browsers.fetch(&canceled, &mut |progress| {
                chromium.set(Some(ChromiumState::Downloading {
                    progress: Some(progress.clone()),
                }));
            });
            chromium.set(match outcome {
                Ok(_) => None,
                Err(error) => Some(ChromiumState::Failed {
                    message: error.to_string(),
                }),
            });
        });
        Ok(started)
    }

    pub fn cancel(&self) {
        self.browsers.cancel();
    }
}

/// `|■■■■    |  40% of 85.2 MiB` 줄의 퍼센트와 전체 크기.
fn parse_progress(line: &str) -> Option<(u64, u64)> {
    let (before, after) = line.split_once("% of ")?;
    let percent = before.rsplit(['|', ' ']).next()?.parse().ok()?;
    let mebibytes: f64 = after.trim().strip_suffix(" MiB")?.parse().ok()?;
    Some((percent, (mebibytes * 1024.0 * 1024.0) as u64))
}

/// `folder` 아래에서 받는 중인 압축 파일의 크기.
fn downloaded_bytes(folder: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(folder) else {
        return 0;
    };
    entries
        .flatten()
        .filter_map(|entry| fs::read_dir(entry.path()).ok())
        .flat_map(|files| files.flatten())
        .filter(|file| file.path().extension().is_some_and(|name| name == "zip"))
        .filter_map(|file| file.metadata().ok())
        .map(|metadata| metadata.len())
        .sum()
}

/// 표준 오류의 마지막 `Error:` 줄이 가장 안쪽 원인이다. 거기 없으면 표준 출력의 것, 그것도
/// 없으면 표준 오류의 마지막 줄을 쓴다.
fn failure_reason(errors: &[String], reports: &[String]) -> String {
    let cause = |lines: &[String]| {
        lines
            .iter()
            .rev()
            .find_map(|line| line.strip_prefix("Error: ").map(str::to_owned))
    };
    cause(errors)
        .or_else(|| cause(reports))
        .or_else(|| errors.iter().rev().find(|line| !line.is_empty()).cloned())
        .unwrap_or_else(|| "내려받기 프로그램이 이유 없이 끝났습니다".to_owned())
}
