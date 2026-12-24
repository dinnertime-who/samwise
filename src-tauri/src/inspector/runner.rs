//! 화면이 보는 검수. 상태를 하나 두고 바뀔 때마다 알려, 화면을 다시 불러와도 이어 보인다.
//!
//! 시작 → 고정과 계획 → 막는 것 확인 → 지난 확인과 비교 → 실행 순서다. 계획이 지난번과 다르면
//! `Confirming`에서 `Planned`를 쥐고 답을 기다린다.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use serde_json::{Map, Value};

use super::browser::Browsers;
use super::results::{Results, Run, WorkDir, read_image};
use super::run::{Confirmed, Ended, Inspector, Planned, Prepared};
use crate::cleanup::{Cleanup, Item};
use crate::error::{AppError, Result};
use crate::run_approval::{Approvals, Check, Record};
use crate::secrets::{Credential, RoleKey, SecretStore, Unavailable};
use crate::spec_files::{Id, ScenarioKey, SpecStore, url_origin};

/// 시작 한 번. `attempt`로 화면이 본 것과 지금 것이 같은지 안다.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attempt {
    pub attempt: Id,
    pub workspace_id: Id,
    pub project_id: Id,
    pub scenario_id: Id,
}

impl Attempt {
    fn key(&self) -> ScenarioKey {
        ScenarioKey {
            workspace_id: self.workspace_id.clone(),
            project_id: self.project_id.clone(),
            scenario_id: self.scenario_id.clone(),
        }
    }
}

/// 검수를 시작하지 않은 이유. 화면은 이 값으로 다음 행동을 잇는다. `url`은 검수 주소다.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(
    tag = "reason",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Block {
    BrowserMissing,
    PasswordMissing {
        role_id: Id,
        url: String,
    },
    OriginMismatch {
        role_id: Id,
        url: String,
        registered: String,
        requested: String,
    },
    SecretStore {
        role_id: Id,
        unavailable: Unavailable,
        message: String,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(
    tag = "phase",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum InspectionState {
    Idle,
    Preparing {
        #[serde(flatten)]
        attempt: Attempt,
    },
    Confirming {
        #[serde(flatten)]
        attempt: Attempt,
        plan: Record,
        /// 지난번에 확인한 것. 처음이면 없다.
        previous: Option<Record>,
    },
    Running {
        #[serde(flatten)]
        attempt: Attempt,
        display: Value,
        /// 검수기가 마지막으로 알린 진행. 해석하지 않는다.
        progress: Option<Value>,
        canceling: bool,
    },
    /// 결과를 보관했다. 내용은 `run.id`로 읽는다.
    Finished {
        #[serde(flatten)]
        attempt: Attempt,
        run: Run,
    },
    /// `has_result`면 `read_canceled_inspection_result`로 읽는다.
    Canceled {
        #[serde(flatten)]
        attempt: Attempt,
        has_result: bool,
    },
    /// 검수 중단됨. 통과도 실패도 아니다.
    Interrupted {
        #[serde(flatten)]
        attempt: Attempt,
        reason: String,
    },
    /// 검수기가 거절했다.
    Refused {
        #[serde(flatten)]
        attempt: Attempt,
        refusal: Map<String, Value>,
    },
    Blocked {
        #[serde(flatten)]
        attempt: Attempt,
        block: Block,
    },
}

impl InspectionState {
    fn is_busy(&self) -> bool {
        matches!(
            self,
            Self::Preparing { .. } | Self::Confirming { .. } | Self::Running { .. }
        )
    }
}

/// 결과 하나와, 그 이미지의 파일 이름을 뒤에 붙이면 주소가 되는 값.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultView {
    pub result: Value,
    pub image_base: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CanceledView {
    #[serde(flatten)]
    pub attempt: Attempt,
    #[serde(flatten)]
    pub view: ResultView,
}

type Listener = Box<dyn Fn(&InspectionState) + Send + Sync>;

pub struct Parts {
    pub inspector: Inspector,
    pub browsers: Browsers,
    pub results: Results,
    pub approvals: Approvals,
    pub store: Arc<SpecStore>,
    pub secrets: Arc<dyn SecretStore>,
    pub cleanup: Arc<Cleanup>,
    pub emit: Listener,
}

pub struct Runner {
    parts: Parts,
    inner: Mutex<Inner>,
}

struct Inner {
    state: InspectionState,
    /// `Confirming`일 때의 검수.
    planned: Option<Box<Planned>>,
    /// 계획을 만드는 동안 취소를 요청했다.
    cancel_requested: bool,
    /// 취소한 검수의 결과. 다음 검수가 실행되거나 앱을 끌 때까지 둔다.
    canceled: Option<(Attempt, WorkDir)>,
}

/// 지우는 동안 검수가 시작되지 않게 잡는 자리.
pub struct Hold {
    _slot: super::run::Hold,
}

impl Runner {
    pub fn new(parts: Parts) -> Self {
        Self {
            parts,
            inner: Mutex::new(Inner {
                state: InspectionState::Idle,
                planned: None,
                cancel_requested: false,
                canceled: None,
            }),
        }
    }

    fn inner(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn state(&self) -> InspectionState {
        self.inner().state.clone()
    }

    /// 상태를 바꾸고 알린다. 잠근 채 알려 알림의 순서가 바뀐 순서와 같다.
    fn set(&self, inner: &mut Inner, state: InspectionState) {
        inner.state = state;
        (self.parts.emit)(&inner.state);
    }

    fn finish_with(&self, state: InspectionState) {
        let mut inner = self.inner();
        self.set(&mut inner, state);
    }

    fn workspace_id(&self) -> Result<Id> {
        Ok(self.parts.store.locked()?.workspace_id().clone())
    }

    /// 저장된 명세로 검수를 시작한다. 지난번에 확인한 것과 같으면 바로 실행하고, 다르면
    /// `Confirming`에서 멈춘다.
    pub fn start(self: &Arc<Self>, project_id: Id, scenario_id: Id) -> Result<InspectionState> {
        let attempt = Attempt {
            attempt: Id::random()?,
            workspace_id: self.workspace_id()?,
            project_id,
            scenario_id,
        };
        {
            let mut inner = self.inner();
            if inner.state.is_busy() {
                return Err(AppError::InspectorBusy);
            }
            if !self.parts.browsers.is_installed()? {
                let block = Block::BrowserMissing;
                self.set(&mut inner, InspectionState::Blocked { attempt, block });
                return Ok(inner.state.clone());
            }
            inner.cancel_requested = false;
            let preparing = InspectionState::Preparing {
                attempt: attempt.clone(),
            };
            self.set(&mut inner, preparing);
        }
        self.prepare(attempt)
            .inspect_err(|_| self.finish_with(InspectionState::Idle))?;
        Ok(self.state())
    }

    fn prepare(self: &Arc<Self>, attempt: Attempt) -> Result<()> {
        let parts = &self.parts;
        let prepared =
            parts
                .inspector
                .prepare(&parts.store, &attempt.project_id, &attempt.scenario_id)?;
        let state = match prepared {
            Prepared::Planned(planned) => return self.review(attempt, planned),
            Prepared::Refused(refusal) => InspectionState::Refused { attempt, refusal },
            Prepared::Ended(Ended::Interrupted { reason }) => {
                InspectionState::Interrupted { attempt, reason }
            }
            Prepared::Ended(_) => InspectionState::Idle,
        };
        self.finish_with(state);
        Ok(())
    }

    fn review(self: &Arc<Self>, attempt: Attempt, planned: Box<Planned>) -> Result<()> {
        let Some(record) = planned.record() else {
            drop(planned);
            let reason = "검수기의 계획을 읽지 못했습니다".to_owned();
            self.finish_with(InspectionState::Interrupted { attempt, reason });
            return Ok(());
        };
        // 비밀번호가 없으면 확인 창을 띄우기 전에 알린다.
        let credential = match self.credential(&planned, &record) {
            Ok(credential) => credential,
            Err(block) => {
                drop(planned);
                self.finish_with(InspectionState::Blocked { attempt, block });
                return Ok(());
            }
        };
        match self.parts.approvals.check(planned.key(), &record.approval) {
            Check::Same(approved) => {
                self.launch(attempt, planned.confirm(approved), record, credential)
            }
            Check::Changed(previous) => {
                let mut inner = self.inner();
                if inner.cancel_requested {
                    drop(planned);
                    self.set(&mut inner, InspectionState::Idle);
                } else {
                    inner.planned = Some(planned);
                    let confirming = InspectionState::Confirming {
                        attempt,
                        plan: record,
                        previous,
                    };
                    self.set(&mut inner, confirming);
                }
                Ok(())
            }
        }
    }

    /// 계정을 쓰는 계획이면 그 권한의 비밀번호. 등록한 출처가 여는 출처와 같아야 한다.
    fn credential(
        &self,
        planned: &Planned,
        record: &Record,
    ) -> std::result::Result<Option<Credential>, Block> {
        let Some(account) = planned.account() else {
            return Ok(None);
        };
        let role_id = account.role_id.clone();
        let key = RoleKey {
            workspace_id: planned.key().workspace_id.clone(),
            project_id: planned.key().project_id.clone(),
            role_id: role_id.clone(),
        };
        let url = record.approval["url"]
            .as_str()
            .unwrap_or_default()
            .to_owned();
        match self.parts.secrets.read(&key) {
            Ok(Some(credential)) => {
                let other = planned
                    .origins()
                    .iter()
                    .find(|origin| **origin != credential.origin);
                match other {
                    None => Ok(Some(credential)),
                    Some(requested) => Err(Block::OriginMismatch {
                        role_id,
                        url,
                        registered: credential.origin,
                        requested: requested.clone(),
                    }),
                }
            }
            Ok(None) => Err(Block::PasswordMissing { role_id, url }),
            Err(error) => Err(Block::SecretStore {
                role_id,
                unavailable: error.reason,
                message: error.message,
            }),
        }
    }

    /// 사용자가 확인 창에서 실행을 골랐다. `attempt`가 지금 기다리는 것이 아니면 아무 일도 없다.
    pub fn confirm(self: &Arc<Self>, attempt_id: &Id) -> Result<InspectionState> {
        let (attempt, planned, record) = {
            let mut inner = self.inner();
            let (attempt, record) = match &inner.state {
                InspectionState::Confirming { attempt, plan, .. }
                    if attempt.attempt == *attempt_id =>
                {
                    (attempt.clone(), plan.clone())
                }
                state => return Ok(state.clone()),
            };
            let Some(planned) = inner.planned.take() else {
                return Ok(inner.state.clone());
            };
            inner.cancel_requested = false;
            let preparing = InspectionState::Preparing {
                attempt: attempt.clone(),
            };
            self.set(&mut inner, preparing);
            (attempt, planned, record)
        };
        // 확인 창을 보는 동안 비밀번호를 지웠을 수 있어 다시 읽는다.
        match self.credential(&planned, &record) {
            Err(block) => {
                drop(planned);
                self.finish_with(InspectionState::Blocked { attempt, block });
            }
            Ok(credential) => {
                self.parts
                    .approvals
                    .accept(planned.key(), &record)
                    .and_then(|approved| {
                        let confirmed = planned.confirm(approved);
                        self.launch(attempt, confirmed, record, credential)
                    })
                    .inspect_err(|_| self.finish_with(InspectionState::Idle))?;
            }
        }
        Ok(self.state())
    }

    fn launch(
        self: &Arc<Self>,
        attempt: Attempt,
        confirmed: Confirmed,
        record: Record,
        credential: Option<Credential>,
    ) -> Result<()> {
        // 미뤄 둔 지우기가 새 확인 기록과 결과를 지우지 않게 한다.
        self.parts.cleanup.lock().forget(
            &attempt.workspace_id,
            &Item::Scenario {
                project_id: attempt.project_id.clone(),
                scenario_id: attempt.scenario_id.clone(),
            },
        )?;
        let mut inner = self.inner();
        if inner.cancel_requested {
            drop(confirmed);
            self.set(&mut inner, InspectionState::Idle);
            return Ok(());
        }
        inner.canceled = None;
        let running = InspectionState::Running {
            attempt: attempt.clone(),
            display: record.display,
            progress: None,
            canceling: false,
        };
        self.set(&mut inner, running);
        let runner = Arc::clone(self);
        std::thread::spawn(move || runner.run(attempt, confirmed, credential));
        Ok(())
    }

    fn run(&self, attempt: Attempt, confirmed: Confirmed, credential: Option<Credential>) {
        let ended = confirmed.run(credential, &mut |progress| {
            let mut inner = self.inner();
            if let InspectionState::Running { progress: last, .. } = &mut inner.state {
                *last = Some(progress.clone());
                (self.parts.emit)(&inner.state);
            }
        });
        let mut inner = self.inner();
        let state = match ended {
            Ok(Ended::Finished { run }) => InspectionState::Finished { attempt, run },
            Ok(Ended::Canceled { kept, .. }) => {
                let has_result = kept.is_some();
                inner.canceled = kept.map(|work| (attempt.clone(), work));
                InspectionState::Canceled {
                    attempt,
                    has_result,
                }
            }
            Ok(Ended::Interrupted { reason }) => InspectionState::Interrupted { attempt, reason },
            Ok(Ended::Refused(refusal)) => InspectionState::Refused { attempt, refusal },
            Err(error) => InspectionState::Interrupted {
                attempt,
                reason: error.to_string(),
            },
        };
        self.set(&mut inner, state);
    }

    /// 확인 창이면 그만두고, 진행 중이면 취소한다. 검수 중이 아니면 아무 일도 없다.
    pub fn cancel(&self) -> InspectionState {
        let mut inner = self.inner();
        match &mut inner.state {
            InspectionState::Preparing { .. } => {
                inner.cancel_requested = true;
                self.parts.inspector.cancel();
            }
            InspectionState::Confirming { .. } => {
                // 검수기를 끝낸 뒤에 알려야 바로 다시 시작할 수 있다.
                inner.planned = None;
                self.set(&mut inner, InspectionState::Idle);
            }
            InspectionState::Running { canceling, .. } => {
                *canceling = true;
                (self.parts.emit)(&inner.state);
                self.parts.inspector.cancel();
            }
            _ => {}
        }
        inner.state.clone()
    }

    /// 시나리오, 권한, 프로젝트를 지우는 동안 잡는다.
    pub fn hold(&self) -> Result<Hold> {
        let busy = || AppError::DeleteWhileInspecting;
        if self.inner().state.is_busy() {
            return Err(busy());
        }
        match self.parts.inspector.hold() {
            Ok(slot) => Ok(Hold { _slot: slot }),
            Err(AppError::InspectorBusy) => Err(busy()),
            Err(error) => Err(error),
        }
    }

    /// 지운 시나리오의 취소한 결과는 버린다.
    pub fn discard_canceled(&self, gone: impl Fn(&ScenarioKey) -> bool) {
        let mut inner = self.inner();
        if inner
            .canceled
            .as_ref()
            .is_some_and(|(attempt, _)| gone(&attempt.key()))
        {
            inner.canceled = None;
        }
    }

    pub fn shutdown(&self) {
        self.parts.inspector.shutdown();
        let mut inner = self.inner();
        inner.planned = None;
        inner.canceled = None;
    }

    fn key(&self, project_id: Id, scenario_id: Id) -> Result<ScenarioKey> {
        Ok(ScenarioKey {
            workspace_id: self.workspace_id()?,
            project_id,
            scenario_id,
        })
    }

    /// 지금 연 워크스페이스의 결과. 최근 것부터.
    pub fn results(&self, project_id: Id, scenario_id: Id) -> Result<Vec<Run>> {
        self.parts.results.list(&self.key(project_id, scenario_id)?)
    }

    pub fn result(&self, project_id: Id, scenario_id: Id, run_id: &Id) -> Result<ResultView> {
        let key = self.key(project_id, scenario_id)?;
        Ok(ResultView {
            result: self.parts.results.read(&key, run_id)?,
            image_base: format!(
                "{}/results/{}/{}/{}/",
                url_origin(),
                key.project_id.as_str(),
                key.scenario_id.as_str(),
                run_id.as_str()
            ),
        })
    }

    /// 지금 연 워크스페이스에서 취소한 검수의 끝난 페이지까지의 결과.
    pub fn canceled_result(&self) -> Result<Option<CanceledView>> {
        let workspace_id = self.workspace_id()?;
        let inner = self.inner();
        let Some((attempt, work)) = inner
            .canceled
            .as_ref()
            .filter(|(attempt, _)| attempt.workspace_id == workspace_id)
        else {
            return Ok(None);
        };
        Ok(Some(CanceledView {
            attempt: attempt.clone(),
            view: ResultView {
                result: super::results::read_result(&work.output())?,
                image_base: format!("{}/canceled/{}/", url_origin(), attempt.attempt.as_str()),
            },
        }))
    }

    /// `samwise-file` 주소의 `results/<프로젝트>/<시나리오>/<실행>/<이름>`과
    /// `canceled/<시작>/<이름>`. `workspace_id`는 지금 연 워크스페이스다.
    pub fn image(&self, workspace_id: &Id, path: &str) -> Option<Vec<u8>> {
        let parts: Vec<&str> = path.split('/').collect();
        match parts.as_slice() {
            ["results", project, scenario, run, name] => {
                let key = ScenarioKey {
                    workspace_id: workspace_id.clone(),
                    project_id: Id::new(project)?,
                    scenario_id: Id::new(scenario)?,
                };
                let folder = self.parts.results.run_folder(&key, &Id::new(run)?);
                read_image(&folder, name)
            }
            ["canceled", attempt_id, name] => {
                let output = {
                    let inner = self.inner();
                    let (attempt, work) = inner.canceled.as_ref()?;
                    let same = attempt.workspace_id == *workspace_id
                        && attempt.attempt.as_str() == *attempt_id;
                    same.then(|| work.output())?
                };
                read_image(&output, name)
            }
            _ => None,
        }
    }
}
