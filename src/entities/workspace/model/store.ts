import { createStore } from "zustand/vanilla";
import type {
  AppError,
  OpenedWorkspace,
  RecentWorkspace,
} from "../../../shared/api/index.ts";

/** 워크스페이스를 열지 못한 이유 */
export type OpenFailure = {
  /** 열려던 폴더 */
  path: string;
  error: AppError;
};

export type WorkspaceView =
  | { phase: "starting" }
  | { phase: "start"; error?: OpenFailure }
  | { phase: "opening"; name: string }
  | { phase: "open"; workspace: OpenedWorkspace };

export type WorkspaceStore = {
  view: WorkspaceView;
  /** 최근 것부터 */
  recent: RecentWorkspace[];
  /** 다른 워크스페이스를 연 채로 있을 때, 열지 못한 이유 */
  switchFailure: OpenFailure | null;
  /** 작업 영역 위에 알릴 것 */
  alert: string | null;
};

export const workspaceStore = createStore<WorkspaceStore>()(() => ({
  view: { phase: "starting" },
  recent: [],
  switchFailure: null,
  alert: null,
}));

export function openedNow(): OpenedWorkspace | null {
  const { view } = workspaceStore.getState();
  return view.phase === "open" ? view.workspace : null;
}
