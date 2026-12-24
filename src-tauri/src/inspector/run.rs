//! 검수 한 번. 명세의 규칙은 모르므로 계획, 진행, 결과의 속은 해석하지 않고 전달한다.
//!
//! `Inspector::prepare` → `Planned` → (확인) → `Confirmed::run` → `Ended` 순서다. `run` 요청은
//! `Confirmed`만 보낼 수 있다. `Planned`와 `Confirmed`를 버리면 검수기가 끝난다. 브라우저를 열어야
//! 알 수 있는 것은 `run` 뒤에도 거절된다.

use std::path::Path;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, TryRecvError, channel};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::process::{InspectorPaths, Output, Process};
use super::results::{RESULT_FILE, Results, Run, WorkDir};
use crate::error::{AppError, Result};
use crate::run_approval::{Approved, Record};
use crate::secrets::{Credential, Password};
use crate::spec_files::{
    FileProblem, FontFile, Id, ProblemReason, ProjectEntry, ScenarioKey, Snapshot, SpecRef,
    SpecStore,
};

/// 검수기를 기다리는 시간.
#[derive(Debug, Clone, Copy)]
pub struct Timing {
    /// `cancel`을 보낸 뒤 `canceled`를 기다리는 시간.
    pub cancel: Duration,
    /// 입력을 닫은 뒤 스스로 끝나기를 기다리는 시간.
    pub exit: Duration,
}

impl Default for Timing {
    fn default() -> Self {
        Self {
            cancel: Duration::from_secs(5),
            exit: Duration::from_secs(2),
        }
    }
}

#[derive(Serialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
enum Request<'a> {
    Prepare {
        project_id: &'a Id,
        scenario_id: &'a Id,
        files: Vec<FileText<'a>>,
        unreadable: Vec<Unreadable<'a>>,
        projects: &'a [ProjectEntry],
        fonts: Vec<Font<'a>>,
        output_dir: &'a Path,
    },
    Run {
        password: Option<&'a str>,
        allowed_origins: &'a [String],
    },
    Cancel,
}

#[derive(Serialize)]
struct FileText<'a> {
    r#ref: &'a SpecRef,
    text: &'a str,
}

#[derive(Serialize)]
struct Unreadable<'a> {
    path: &'a str,
    reason: ProblemReason,
}

/// 글꼴 파일 하나. `name`은 글꼴 이름(family)이고 `path`는 고정한 복사본이다.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Font<'a> {
    name: &'a str,
    #[serde(flatten)]
    file: &'a FontFile,
    path: &'a Path,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum Message {
    Refused(Map<String, Value>),
    Planned {
        plan: Value,
        origins: Vec<String>,
        account: Option<Account>,
    },
    Progress {
        progress: Value,
    },
    Finished {},
    Canceled {
        result: Value,
    },
    Failed {
        message: String,
    },
}

/// 검수에 쓰는 테스트 계정의 권한.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub role_id: Id,
}

enum Event {
    Output(Output),
    Cancel,
}

/// 검수가 끝난 모습.
#[derive(Debug)]
pub enum Ended {
    /// 결과를 보관했다.
    Finished { run: Run },
    /// 보관하지 않는다. `result`는 끝난 페이지까지의 결과이고, 검수기가 답하지 않았으면 없다.
    /// `kept`는 그 결과와 이미지가 있는 임시 폴더이며 버리면 지워진다.
    Canceled {
        result: Option<Value>,
        kept: Option<WorkDir>,
    },
    /// 검수 중단됨. 통과도 실패도 아니다.
    Interrupted { reason: String },
    /// 브라우저를 연 뒤 검수할 주소를 열기 전에 거절했다. `Prepared::Refused`와 같은 모양이다.
    Refused(Map<String, Value>),
}

pub enum Prepared {
    /// 검수기의 `refused` 메시지에서 `type`을 뺀 것.
    Refused(Map<String, Value>),
    Planned(Box<Planned>),
    Ended(Ended),
}

/// 앱에 하나만 두어 검수를 한 번에 하나만 한다.
#[derive(Clone)]
pub struct Inspector {
    shared: Arc<Shared>,
}

struct Shared {
    paths: InspectorPaths,
    results: Results,
    timing: Timing,
    active: Mutex<Option<Active>>,
}

struct Active {
    events: Sender<Event>,
    process: Option<Arc<Process>>,
}

impl Shared {
    fn active(&self) -> MutexGuard<'_, Option<Active>> {
        self.active.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// 검수하지 않는 동안 검수의 시작을 막는 자리.
pub struct Hold {
    _slot: Slot,
}

/// 검수 중이라는 자리. 버리면 다음 검수를 시작할 수 있다.
struct Slot(Arc<Shared>);

impl Drop for Slot {
    fn drop(&mut self) {
        *self.0.active() = None;
    }
}

impl Inspector {
    pub fn new(paths: InspectorPaths, results: Results, timing: Timing) -> Self {
        Self {
            shared: Arc::new(Shared {
                paths,
                results,
                timing,
                active: Mutex::new(None),
            }),
        }
    }

    /// 진행 중인 검수를 취소한다. 검수 중이 아니면 아무 일도 없다.
    pub fn cancel(&self) {
        if let Some(active) = self.shared.active().as_ref() {
            // 검수가 막 끝났으면 받는 쪽이 없다.
            let _ = active.events.send(Event::Cancel);
        }
    }

    /// 검수를 시작하지 못하게 자리를 잡는다. 검수 중이면 `InspectorBusy`다.
    pub fn hold(&self) -> Result<Hold> {
        let (events, _) = channel();
        Ok(Hold {
            _slot: self.claim(events)?,
        })
    }

    /// 앱을 끝낼 때 검수기를 끝낸다.
    pub fn shutdown(&self) {
        let process = self
            .shared
            .active()
            .as_ref()
            .and_then(|active| active.process.clone());
        if let Some(process) = process {
            process.stop();
        }
    }

    /// 저장된 명세와 글꼴을 고정하고 검수기에 계획을 만들게 한다.
    pub fn prepare(
        &self,
        store: &SpecStore,
        project_id: &Id,
        scenario_id: &Id,
    ) -> Result<Prepared> {
        let (events, received) = channel();
        let slot = self.claim(events.clone())?;
        let work = self.shared.results.work_dir()?;
        let output = work.output();
        let snapshot = store.locked()?.snapshot(&work.fonts())?;
        let timing = self.shared.timing;
        let process = Arc::new(Process::spawn(
            self.shared.paths.inspector_command(),
            timing.exit,
            move |output| {
                // 검수를 버린 뒤에 온 것은 받을 곳이 없다.
                let _ = events.send(Event::Output(output));
            },
        )?);
        if let Some(active) = self.shared.active().as_mut() {
            active.process = Some(Arc::clone(&process));
        }
        let mut session = Session {
            target: ScenarioKey {
                workspace_id: snapshot.workspace_id.clone(),
                project_id: project_id.clone(),
                scenario_id: scenario_id.clone(),
            },
            events: received,
            process,
            cancel_deadline: None,
            password: None,
            work: Some(work),
            slot,
        };
        session
            .process
            .send(&prepare_request(&session.target, &snapshot, &output))?;
        Ok(match session.next() {
            Ok(Message::Refused(refusal)) => Prepared::Refused(refusal),
            Ok(Message::Planned {
                plan,
                origins,
                account,
            }) => Prepared::Planned(Box::new(Planned {
                session,
                plan,
                origins,
                account,
            })),
            Ok(_) => Prepared::Ended(out_of_order()),
            Err(ended) => Prepared::Ended(ended),
        })
    }

    fn claim(&self, events: Sender<Event>) -> Result<Slot> {
        let mut active = self.shared.active();
        if active.is_some() {
            return Err(AppError::InspectorBusy);
        }
        *active = Some(Active {
            events,
            process: None,
        });
        Ok(Slot(Arc::clone(&self.shared)))
    }
}

fn prepare_request<'a>(
    target: &'a ScenarioKey,
    snapshot: &'a Snapshot,
    output_dir: &'a Path,
) -> Request<'a> {
    Request::Prepare {
        project_id: &target.project_id,
        scenario_id: &target.scenario_id,
        files: snapshot
            .files
            .iter()
            .map(|file| FileText {
                r#ref: &file.spec_ref,
                text: &file.text,
            })
            .collect(),
        unreadable: snapshot
            .problems
            .iter()
            .map(|FileProblem { path, reason, .. }| Unreadable {
                path,
                reason: *reason,
            })
            .collect(),
        projects: &snapshot.projects,
        fonts: snapshot
            .fonts
            .iter()
            .map(|(file, path)| Font {
                name: &file.family,
                file,
                path,
            })
            .collect(),
        output_dir,
    }
}

fn canceled(result: Option<Value>) -> Ended {
    Ended::Canceled { result, kept: None }
}

fn out_of_order() -> Ended {
    Ended::Interrupted {
        reason: "검수기가 차례에 맞지 않는 메시지를 보냈습니다".into(),
    }
}

/// 켜 둔 검수기 하나. 버리면 검수기를 끝낸 뒤 폴더를 지우고 자리를 비운다.
struct Session {
    target: ScenarioKey,
    events: Receiver<Event>,
    process: Arc<Process>,
    cancel_deadline: Option<Instant>,
    password: Option<Password>,
    /// 결과를 옮기거나 남길 때까지 있다. `process`를 끝낸 뒤에 지워야 한다.
    work: Option<WorkDir>,
    slot: Slot,
}

impl Drop for Session {
    fn drop(&mut self) {
        self.process.stop();
    }
}

impl Session {
    /// 취소한 검수가 결과 파일을 남겼으면 임시 폴더를 함께 넘긴다.
    fn keep(&mut self, ended: Ended) -> Ended {
        let Ended::Canceled {
            result: Some(result),
            ..
        } = ended
        else {
            return ended;
        };
        // 검수기가 끝난 뒤에는 더 쓰는 파일이 없다.
        self.process.stop();
        let kept = self
            .work
            .take()
            .filter(|work| work.output().join(RESULT_FILE).is_file());
        Ended::Canceled {
            result: Some(result),
            kept,
        }
    }

    /// 검수기의 다음 메시지. 검수가 여기서 끝나면 `Err`다. 취소 요청은 여기서 검수기에 전한다.
    fn next(&mut self) -> std::result::Result<Message, Ended> {
        loop {
            let event = match self.cancel_deadline {
                None => self
                    .events
                    .recv()
                    .map_err(|_| RecvTimeoutError::Disconnected),
                Some(deadline) => {
                    let left = deadline.saturating_duration_since(Instant::now());
                    // 메시지가 계속 와도 기한은 지난다.
                    if left.is_zero() {
                        return Err(canceled(None));
                    }
                    self.events.recv_timeout(left)
                }
            };
            let line = match event {
                Ok(Event::Cancel) => {
                    self.cancel();
                    continue;
                }
                Ok(Event::Output(Output::Line(line))) => line,
                Ok(Event::Output(Output::ErrorLine(_))) => continue,
                Err(RecvTimeoutError::Timeout) => continue,
                Ok(Event::Output(Output::Closed)) | Err(RecvTimeoutError::Disconnected) => {
                    return Err(self.stopped("검수기가 도중에 꺼졌습니다".into()));
                }
            };
            let canceling = self.cancel_deadline.is_some();
            // 읽지 못한 줄은 오류 문구에 넣지 않는다. 비밀번호가 섞였을 수 있다.
            return match serde_json::from_slice(&line) {
                Err(_) => Err(self.stopped("검수기의 메시지를 읽지 못했습니다".into())),
                Ok(Message::Failed { message }) => Err(self.stopped(match &self.password {
                    Some(password) => password.redact(&message),
                    None => message,
                })),
                Ok(Message::Canceled { result }) if canceling => Err(canceled(Some(result))),
                Ok(Message::Canceled { .. }) => Err(out_of_order()),
                Ok(Message::Planned { .. } | Message::Refused(_)) if canceling => {
                    Err(canceled(None))
                }
                Ok(message) => Ok(message),
            };
        }
    }

    fn cancel(&mut self) {
        if self.cancel_deadline.is_none() {
            // 이미 끝난 검수기에는 보내지 못한다. 출력이 닫힌 것을 곧 받는다.
            let _ = self.process.send(&Request::Cancel);
            self.cancel_deadline = Some(Instant::now() + self.slot.0.timing.cancel);
        }
    }

    /// 취소를 요청한 뒤에 멈췄으면 중단이 아니라 취소다.
    fn stopped(&self, reason: String) -> Ended {
        match self.cancel_deadline {
            Some(_) => canceled(None),
            None => Ended::Interrupted { reason },
        }
    }

    /// 확인을 기다리는 동안 온 취소나 종료.
    fn ended_while_waiting(&mut self) -> Option<Ended> {
        match self.events.try_recv() {
            Err(TryRecvError::Empty) => None,
            Ok(Event::Cancel) => Some(canceled(None)),
            Ok(Event::Output(Output::Line(_) | Output::ErrorLine(_))) => Some(out_of_order()),
            Ok(Event::Output(Output::Closed)) | Err(TryRecvError::Disconnected) => {
                Some(self.stopped("검수기가 도중에 꺼졌습니다".into()))
            }
        }
    }
}

/// 확인을 기다리는 검수.
pub struct Planned {
    session: Session,
    plan: Value,
    origins: Vec<String>,
    account: Option<Account>,
}

impl Planned {
    /// `approval`과 `display`. 속은 검수기와 화면만 안다. 둘 중 하나가 없으면 `None`이다.
    pub fn record(&self) -> Option<Record> {
        serde_json::from_value(self.plan.clone()).ok()
    }

    pub fn key(&self) -> &ScenarioKey {
        &self.session.target
    }

    pub fn origins(&self) -> &[String] {
        &self.origins
    }

    pub fn account(&self) -> Option<&Account> {
        self.account.as_ref()
    }

    pub fn confirm(self, _: Approved) -> Confirmed {
        Confirmed(self)
    }
}

/// 확인받은 검수.
pub struct Confirmed(Planned);

impl Confirmed {
    /// 검수를 끝까지 진행한다. `account`가 없으면 비밀번호는 보내지 않는다. 비밀번호는 여는
    /// 출처가 모두 등록한 출처일 때만 보낸다.
    pub fn run(
        self,
        credential: Option<Credential>,
        on_progress: &mut dyn FnMut(&Value),
    ) -> Result<Ended> {
        let Planned {
            mut session,
            origins,
            account,
            ..
        } = self.0;
        if let Some(ended) = session.ended_while_waiting() {
            return Ok(ended);
        }
        session.password = match account {
            Some(_) => {
                let credential = credential.ok_or(AppError::PasswordMissing)?;
                if !origins.iter().all(|origin| *origin == credential.origin) {
                    return Err(AppError::PasswordOriginMismatch);
                }
                Some(credential.password)
            }
            None => None,
        };
        session.process.send(&Request::Run {
            password: session.password.as_ref().map(Password::expose),
            allowed_origins: &origins,
        })?;
        loop {
            match session.next() {
                Ok(Message::Progress { progress }) => on_progress(&progress),
                Ok(Message::Finished {}) => break,
                Ok(Message::Refused(refusal)) => return Ok(Ended::Refused(refusal)),
                Ok(_) => return Ok(out_of_order()),
                Err(ended) => return Ok(session.keep(ended)),
            }
        }
        // 검수기가 끝난 뒤에 옮겨야 더 쓰는 파일이 없다.
        session.process.stop();
        let results = &session.slot.0.results;
        let output = session
            .work
            .as_ref()
            .map(WorkDir::output)
            .unwrap_or_default();
        match results.save(&session.target, &output) {
            Ok(run) => Ok(Ended::Finished { run }),
            Err(AppError::FileMissing(_)) => Ok(Ended::Interrupted {
                reason: "검수기가 결과 파일을 남기지 않았습니다".into(),
            }),
            Err(error) => Err(error),
        }
    }
}
