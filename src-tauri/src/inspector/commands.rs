use std::sync::Arc;

use tauri::State;

use super::browser::{Chromium, ChromiumState};
use super::results::Run;
use super::runner::{CanceledView, InspectionState, ResultView, Runner};
use crate::error::Result;
use crate::spec_files::Id;

type Inspection<'a> = State<'a, Arc<Runner>>;

#[tauri::command(async)]
pub fn start_inspection(
    runner: Inspection<'_>,
    project_id: Id,
    scenario_id: Id,
) -> Result<InspectionState> {
    runner.start(project_id, scenario_id)
}

#[tauri::command(async)]
pub fn confirm_inspection(runner: Inspection<'_>, attempt: Id) -> Result<InspectionState> {
    runner.confirm(&attempt)
}

#[tauri::command(async)]
pub fn cancel_inspection(runner: Inspection<'_>) -> InspectionState {
    runner.cancel()
}

#[tauri::command(async)]
pub fn inspection_state(runner: Inspection<'_>) -> InspectionState {
    runner.state()
}

#[tauri::command(async)]
pub fn list_inspection_results(
    runner: Inspection<'_>,
    project_id: Id,
    scenario_id: Id,
) -> Result<Vec<Run>> {
    runner.results(project_id, scenario_id)
}

#[tauri::command(async)]
pub fn read_inspection_result(
    runner: Inspection<'_>,
    project_id: Id,
    scenario_id: Id,
    run_id: Id,
) -> Result<ResultView> {
    runner.result(project_id, scenario_id, &run_id)
}

#[tauri::command(async)]
pub fn read_canceled_inspection_result(runner: Inspection<'_>) -> Result<Option<CanceledView>> {
    runner.canceled_result()
}

#[tauri::command(async)]
pub fn chromium_state(chromium: State<'_, Arc<Chromium>>) -> Result<ChromiumState> {
    chromium.state()
}

#[tauri::command(async)]
pub fn download_chromium(chromium: State<'_, Arc<Chromium>>) -> Result<ChromiumState> {
    chromium.download()
}

#[tauri::command(async)]
pub fn cancel_chromium_download(chromium: State<'_, Arc<Chromium>>) {
    chromium.cancel();
}
