import { invoke } from "@tauri-apps/api/core";

export type RecentWorkspace = {
  id: string;
  name: string;
  path: string;
  missing: boolean;
};

export type AppState = {
  /** 최근 것부터 */
  recentWorkspaces: RecentWorkspace[];
  lastWorkspacePath: string | null;
};

export function loadAppState(): Promise<AppState> {
  return invoke("load_app_state");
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
