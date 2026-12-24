import { invoke } from "@tauri-apps/api/core";
import type { AppState, AppStatePatch, Id } from "./types";

export function loadAppState(): Promise<AppState> {
  return invoke("load_app_state");
}

export function updateAppState(patch: AppStatePatch): Promise<AppState> {
  return invoke("update_app_state", { patch });
}

export function forgetRecentWorkspace(path: string): Promise<AppState> {
  return invoke("forget_recent_workspace", { path });
}

/** 고른 폴더의 워크스페이스 id가 다르면 `differentWorkspace`. */
export function relocateRecentWorkspace(request: {
  from: string;
  to: string;
}): Promise<AppState> {
  return invoke("relocate_recent_workspace", request);
}

export function rememberProject(projectId: Id): Promise<AppState> {
  return invoke("remember_project", { projectId });
}
