//! 검수기(Node 사이드카)를 켜고 끄고, 검수 한 번을 진행하고, 결과를 보관하고, Chromium을 받는다.

mod browser;
pub mod commands;
mod process;
#[cfg(test)]
mod real_tests;
mod results;
mod run;
mod runner;
#[cfg(test)]
mod tests;

use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

pub use results::Results;
pub use runner::{Hold, Runner};

use crate::cleanup::Cleanup;
use crate::error::{AppError, Result};
use crate::run_approval::Approvals;
use crate::secrets::SecretStore;
use crate::spec_files::SpecStore;
use browser::{Browsers, Chromium};
use process::InspectorPaths;
use run::{Inspector, Timing};

/// 검수를 실행하지 않고 지울 자리만 잡는 테스트용 검수.
#[cfg(test)]
pub fn idle_runner(app_data: &std::path::Path, store: Arc<SpecStore>) -> Runner {
    let paths = InspectorPaths {
        node: app_data.join("node"),
        root: app_data.to_path_buf(),
        browsers: app_data.to_path_buf(),
    };
    let results = Results::new(app_data);
    Runner::new(runner::Parts {
        inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
        browsers: Browsers::new(paths),
        results,
        approvals: Approvals::new(app_data),
        store,
        secrets: Arc::new(crate::secrets::MemoryStore::default()),
        cleanup: Arc::new(Cleanup::new(app_data)),
        emit: Box::new(|_| {}),
    })
}

const INSPECTION_EVENT: &str = "inspection-changed";
const CHROMIUM_EVENT: &str = "chromium-changed";

fn emit(app: &AppHandle, event: &str, payload: &impl serde::Serialize) {
    if let Err(error) = app.emit(event, payload) {
        eprintln!("{error}");
    }
}

/// 검수 상태를 앱에 등록하고, 앱이 도중에 꺼져 남은 임시 폴더를 지운다. `SpecStore`,
/// `SecretStore`, `Cleanup`을 먼저 등록해야 한다.
pub fn manage(app: &AppHandle) -> Result<()> {
    let paths = InspectorPaths::resolve(app)?;
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::InspectorStart(error.to_string()))?;
    let results = Results::new(&app_data);
    results.remove_leftovers();
    let handle = app.clone();
    let runner = Runner::new(runner::Parts {
        inspector: Inspector::new(paths.clone(), results.clone(), Timing::default()),
        browsers: Browsers::new(paths.clone()),
        results,
        approvals: Approvals::new(&app_data),
        store: Arc::clone(&app.state::<Arc<SpecStore>>()),
        secrets: Arc::clone(&app.state::<Arc<dyn SecretStore>>()),
        cleanup: Arc::clone(&app.state::<Arc<Cleanup>>()),
        emit: Box::new(move |state| emit(&handle, INSPECTION_EVENT, state)),
    });
    let handle = app.clone();
    let chromium = Chromium::new(
        Browsers::new(paths),
        Box::new(move |state| emit(&handle, CHROMIUM_EVENT, state)),
    );
    app.manage(Arc::new(runner));
    app.manage(Arc::new(chromium));
    Ok(())
}

/// 앱을 끝낼 때 검수기와 받기를 끝낸다.
pub fn shutdown(app: &AppHandle) {
    if let Some(chromium) = app.try_state::<Arc<Chromium>>() {
        chromium.cancel();
    }
    if let Some(runner) = app.try_state::<Arc<Runner>>() {
        runner.shutdown();
    }
}
