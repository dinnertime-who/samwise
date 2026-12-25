import {
  type AppError,
  closeWorkspace,
  createWorkspace,
  createWorkspaceHere,
  forgetRecentWorkspace,
  isAppError,
  loadAppState,
  type OpenedWorkspace,
  onOpenRequested,
  openWorkspace,
  rememberProject,
  takeOpenRequest,
} from "../../../shared/api/index.ts";
import type { Id, ParseIssue } from "../../../shared/ui-spec/index.ts";
import { errorLine } from "../lib/error-text.ts";
import { nextEpoch } from "./epoch.ts";
import { clearFonts, loadFonts } from "./fonts.ts";
import { closeDocument, leaveDocument } from "./leave.ts";
import { buildSession, deriveSession, pickProject } from "./session.ts";
import { sessionNow, workspaceStore } from "./store.ts";

export function toOpenError(error: unknown): AppError {
  return isAppError(error)
    ? error
    : { code: "readFailed", message: String(error) };
}

/** 열지 못한 이유를 첫 화면이나 창에 보여준다. */
export function reportOpenFailure(path: string, error: unknown): void {
  const failure = { path, error: toOpenError(error), issues: [] };
  workspaceStore.setState(({ view }) =>
    view.phase === "open"
      ? { switchFailure: failure }
      : { view: { phase: "start", error: failure } },
  );
}

/** 목록에서만 뺀다. 폴더는 지우지 않는다. */
export async function forgetRecent(path: string): Promise<void> {
  const { recentWorkspaces } = await forgetRecentWorkspace(path);
  workspaceStore.setState(({ view, switchFailure }) => ({
    recent: recentWorkspaces,
    switchFailure: switchFailure?.path === path ? null : switchFailure,
    view:
      view.phase === "start" && view.error?.path === path
        ? { phase: "start" }
        : view,
  }));
}

export async function refreshRecent(): Promise<void> {
  const { recentWorkspaces } = await loadAppState();
  workspaceStore.setState({ recent: recentWorkspaces });
}

export async function remember(projectId: Id): Promise<void> {
  try {
    const { recentWorkspaces } = await rememberProject(projectId);
    workspaceStore.setState({ recent: recentWorkspaces });
  } catch (error) {
    workspaceStore.setState({ alert: errorLine(error) });
  }
}

/** 첫 화면으로 돌아간다. */
export async function showStart(
  path?: string,
  error?: AppError,
  issues: ParseIssue[] = [],
): Promise<void> {
  nextEpoch();
  closeDocument();
  clearFonts();
  await closeWorkspace().catch(() => {});
  await refreshRecent().catch(() => {});
  workspaceStore.setState({
    view: {
      phase: "start",
      error: path && error ? { path, error, issues } : undefined,
    },
    alert: null,
    switchFailure: null,
  });
}

/** 연 문서를 저장하고 첫 화면으로 간다. 저장하지 못하면 사용자에게 묻는다. */
export async function leaveToStart(): Promise<void> {
  if (await leaveDocument()) await showStart();
}

/** 지금 연 워크스페이스의 새 모습을 담는다. `wanted`를 열 수 없으면 다른 것을 연다. */
export function show(opened: OpenedWorkspace, wanted: Id | null): void {
  const built = buildSession(opened);
  if (!built.ok) {
    workspaceStore.setState({ alert: errorLine(built.error) });
    return;
  }
  const projectId = pickProject(built.session, wanted);
  workspaceStore.setState({
    view: {
      phase: "open",
      session: deriveSession({ ...built.session, projectId }),
    },
    alert: null,
  });
}

/** 방금 연 워크스페이스를 화면에 둔다. */
async function enter(opened: OpenedWorkspace): Promise<void> {
  const built = buildSession(opened);
  if (!built.ok) {
    await showStart(opened.path, built.error, built.issues);
    return;
  }
  nextEpoch();
  closeDocument();
  clearFonts();
  void loadFonts();
  await refreshRecent().catch(() => {});
  const wanted =
    workspaceStore.getState().recent.find(({ path }) => path === opened.path)
      ?.lastProjectId ?? null;
  const projectId = pickProject(built.session, wanted);
  workspaceStore.setState({
    view: {
      phase: "open",
      session: deriveSession({ ...built.session, projectId }),
    },
    switchFailure: null,
    alert: null,
  });
  if (projectId && projectId !== wanted) await remember(projectId);
}

function folderName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

/** 거짓이면 열지 않았다. 이유는 store에 담는다. */
export async function openWorkspaceAt(path: string): Promise<boolean> {
  if (workspaceStore.getState().view.phase === "opening") return false;
  if (sessionNow() && !(await leaveDocument())) return false;
  const before = workspaceStore.getState().view;
  workspaceStore.setState({
    view: { phase: "opening", name: folderName(path) },
    switchFailure: null,
  });
  let opened: OpenedWorkspace;
  try {
    opened = await openWorkspace(path);
  } catch (error) {
    const failure = { path, error: toOpenError(error), issues: [] };
    await refreshRecent().catch(() => {});
    // 열지 못하면 Rust는 열어 둔 것을 그대로 둔다.
    workspaceStore.setState(
      before.phase === "open"
        ? { view: before, switchFailure: failure }
        : { view: { phase: "start", error: failure } },
    );
    return false;
  }
  await enter(opened);
  return workspaceStore.getState().view.phase === "open";
}

interface NewWorkspace {
  name: string;
  projectName: string;
  projectFolder: string;
}

/**
 * 새 워크스페이스를 만들고 연다. `parent`면 그 안에 이름의 폴더를 만들고, `path`면 그 폴더를
 * 그대로 쓴다. 실패하면 던진다. 거짓이면 연 문서를 떠나지 않았다.
 */
export async function createNewWorkspace(
  request: NewWorkspace & ({ parent: string } | { path: string }),
): Promise<boolean> {
  if (sessionNow() && !(await leaveDocument())) return false;
  const opened =
    "parent" in request
      ? await createWorkspace(request)
      : await createWorkspaceHere(request);
  await enter(opened);
  return true;
}

/** 앱 밖에서 두 번 누른 워크스페이스를 연다. 거짓이면 온 것이 없다. */
async function openRequested(): Promise<boolean> {
  const path = await takeOpenRequest();
  if (!path) return false;
  if (sessionNow()?.path === path) return true;
  const { lock } = workspaceStore.getState();
  if (lock) workspaceStore.setState({ alert: lock.switching });
  else await openWorkspaceAt(path);
  return true;
}

/** 여는 중에 온 요청은 앞의 것이 끝난 뒤에 연다. */
let opening: Promise<unknown> = Promise.resolve();

function inTurn(open: () => Promise<unknown>): Promise<void> {
  const turn = opening.then(open).then(
    () => {},
    (error) => workspaceStore.setState({ alert: errorLine(error) }),
  );
  opening = turn;
  return turn;
}

/** 앱이 켜져 있는 동안 두 번 누른 워크스페이스 파일을 연다. */
export function watchOpenRequests(): void {
  onOpenRequested(() => inTurn(openRequested)).catch((error) =>
    workspaceStore.setState({ alert: errorLine(error) }),
  );
}

let started = false;

/** 앱을 켜면 두 번 누른 워크스페이스를, 없으면 마지막에 연 것을 바로 연다. */
export async function openLastWorkspace(): Promise<void> {
  if (started) return;
  started = true;
  await inTurn(openFirst);
}

async function openFirst(): Promise<void> {
  try {
    const state = await loadAppState();
    workspaceStore.setState({ recent: state.recentWorkspaces });
    if (await openRequested()) return;
    if (state.lastWorkspacePath) {
      await openWorkspaceAt(state.lastWorkspacePath);
      return;
    }
  } catch (error) {
    workspaceStore.setState({ alert: errorLine(error) });
  }
  workspaceStore.setState({ view: { phase: "start" } });
}
