import { useStore } from "zustand";
import { contentsOf } from "./model/contents.ts";
import {
  type ChangeLock,
  sessionNow,
  type WorkspaceStore,
  workspaceStore,
} from "./model/store.ts";

export { deletionLines } from "./lib/deletion-text.ts";
export {
  describeError,
  type ErrorText,
  errorLine,
  problemText,
  REASON_TEXT,
} from "./lib/error-text.ts";
export {
  originOf,
  type PasswordText,
  passwordText,
} from "./lib/password-text.ts";
export { type RefKey, refKey } from "./lib/ref-key.ts";
export { workspaceName } from "./lib/workspace-name.ts";
export { rereadWorkspace, watchChanges } from "./model/changes.ts";
export {
  type ComponentFileRef,
  createComponentFile,
  createPageFile,
  createScenarioFile,
  moveComponents,
  type PageFileRef,
  type ScenarioFileRef,
  trashComponent,
  trashPage,
  trashScenario,
} from "./model/components.ts";
export {
  type BrokenFile,
  brokenFiles,
  type DuplicateComponent,
  duplicateComponents,
} from "./model/contents.ts";
export {
  editDocument,
  endCoalescing,
  redoDocument,
  resolveConflict,
  retrySave,
  undoDocument,
} from "./model/edit.ts";
export type {
  CloseNotice,
  Editing,
  EditorState,
  Loaded,
  Outside,
  Resolution,
  SaveStatus,
} from "./model/editing/index.ts";
export {
  closeDocument,
  dismissCloseNotice,
  leaveDocument,
  openDocument,
  trySave,
} from "./model/leave.ts";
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
export { knownPassword, notePasswordStatus } from "./model/password.ts";
export {
  addProject,
  giveNewProjectId,
  removeProject,
  renameProject,
  renameWorkspace,
  selectProject,
  setProjectInspectionUrl,
} from "./model/projects.ts";
export {
  createRoleFile,
  type RoleChange,
  trashRole,
  updateRole,
} from "./model/roles.ts";
export type {
  DocumentFileKind,
  Problem,
  ProjectItem,
  Session,
} from "./model/session.ts";
export { findOpenable } from "./model/session.ts";
export type {
  ChangeLock,
  FontState,
  LeaveChoice,
  LeaveIntent,
  LeavePrompt,
  OpenFailure,
  WorkspaceState,
  WorkspaceStore,
} from "./model/store.ts";

export { DeleteDocumentDialog } from "./ui/delete-dialog.tsx";
export {
  DeletionNote,
  useDeletionPreview,
  waitingReason,
} from "./ui/deletion-note.tsx";
export { ProjectFields, useProjectFields } from "./ui/project-fields.tsx";

/** 읽기만 한다. 바꾸는 일은 이 조각이 내놓은 함수로 한다. */
export function useWorkspace<T>(selector: (state: WorkspaceStore) => T): T {
  return useStore(workspaceStore, selector);
}

/** 워크스페이스의 상태가 바뀔 때마다 부른다. */
export function subscribeWorkspace(
  listener: (state: WorkspaceStore) => void,
): () => void {
  return workspaceStore.subscribe(listener);
}

export function getWorkspaceState(): WorkspaceStore {
  return workspaceStore.getState();
}

export function dismissSwitchFailure(): void {
  workspaceStore.setState({ switchFailure: null });
}

export function dismissAlert(): void {
  workspaceStore.setState({ alert: null });
}

/** 프로젝트와 워크스페이스를 바꾸거나 지우지 못하게 한다. null이면 푼다. */
export function lockChanges(lock: ChangeLock | null): void {
  workspaceStore.setState({ lock });
}

export function showAlert(alert: string): void {
  workspaceStore.setState({ alert });
}

/** 연 문서를 고치는 중인 내용으로 바꿔 넣은 워크스페이스. 연 것이 없으면 null. */
export function workspaceContents(state: WorkspaceStore) {
  const session = state.view.phase === "open" ? state.view.session : null;
  return session ? contentsOf(session, state.editing) : null;
}

export { sessionNow as getSession };
