import { useStore } from "zustand";
import { type WorkspaceStore, workspaceStore } from "./model/store.ts";

export {
  describeError,
  type ErrorText,
  errorLine,
} from "./lib/error-text.ts";
export { workspaceName } from "./lib/workspace-name.ts";
export {
  createNewWorkspace,
  forgetRecent,
  leaveToStart,
  openLastWorkspace,
  openWorkspaceAt,
  refreshRecent,
  reportOpenFailure,
  watchOpenRequests,
} from "./model/open.ts";
export type { OpenFailure } from "./model/store.ts";
export { openedNow } from "./model/store.ts";
export { AlertNotice } from "./ui/alert-notice.tsx";

/** 읽기만 한다. 바꾸는 일은 이 조각이 내놓은 함수로 한다. */
export function useWorkspace<T>(selector: (state: WorkspaceStore) => T): T {
  return useStore(workspaceStore, selector);
}

export function dismissSwitchFailure(): void {
  workspaceStore.setState({ switchFailure: null });
}
