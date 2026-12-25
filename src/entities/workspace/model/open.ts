import {
  type AppError,
  createWorkspace,
  createWorkspaceHere,
  forgetRecentWorkspace,
  isAppError,
  loadAppState,
  type OpenedWorkspace,
  onOpenRequested,
  openWorkspace,
  takeOpenRequest,
} from "../../../shared/api/index.ts";
import { errorLine } from "../lib/error-text.ts";
import { openedNow, workspaceStore } from "./store.ts";

function toOpenError(error: unknown): AppError {
  return isAppError(error)
    ? error
    : { code: "readFailed", message: String(error) };
}

const showAlert = (error: unknown) =>
  workspaceStore.setState({ alert: errorLine(error) });

/** 열지 못한 이유를 첫 화면이나 창에 보여준다. */
export function reportOpenFailure(path: string, error: unknown): void {
  const failure = { path, error: toOpenError(error) };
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

/** 첫 화면으로 돌아간다. */
export async function leaveToStart(): Promise<void> {
  await refreshRecent().catch(() => {});
  workspaceStore.setState({
    view: { phase: "start" },
    alert: null,
    switchFailure: null,
  });
}

/** 방금 연 워크스페이스를 화면에 둔다. */
async function enter(workspace: OpenedWorkspace): Promise<void> {
  await refreshRecent().catch(() => {});
  workspaceStore.setState({
    view: { phase: "open", workspace },
    switchFailure: null,
    alert: null,
  });
}

function folderName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

/** 열지 못하면 앞에 열어 둔 것을 그대로 두고 이유를 store에 담는다. */
export async function openWorkspaceAt(path: string): Promise<void> {
  const before = workspaceStore.getState().view;
  if (before.phase === "opening") return;
  workspaceStore.setState({
    view: { phase: "opening", name: folderName(path) },
    switchFailure: null,
  });
  try {
    await enter(await openWorkspace(path));
  } catch (error) {
    await refreshRecent().catch(() => {});
    workspaceStore.setState({ view: before });
    reportOpenFailure(path, error);
  }
}

/**
 * 새 워크스페이스를 만들고 연다. `parent`면 그 안에 이름의 폴더를 만들고, `path`면 그 폴더를
 * 그대로 쓴다. 실패하면 던진다.
 */
export async function createNewWorkspace(
  request: { name: string } & ({ parent: string } | { path: string }),
): Promise<void> {
  await enter(
    "parent" in request
      ? await createWorkspace(request)
      : await createWorkspaceHere(request),
  );
}

/** 앱 밖에서 두 번 누른 워크스페이스를 연다. 거짓이면 온 것이 없다. */
async function openRequested(): Promise<boolean> {
  const path = await takeOpenRequest();
  if (!path) return false;
  if (openedNow()?.path !== path) await openWorkspaceAt(path);
  return true;
}

/** 여는 중에 온 요청은 앞의 것이 끝난 뒤에 연다. */
let opening: Promise<void> = Promise.resolve();

function inTurn(open: () => Promise<unknown>): Promise<void> {
  opening = opening.then(open).then(() => {}, showAlert);
  return opening;
}

/** 앱이 켜져 있는 동안 두 번 누른 워크스페이스 파일을 연다. */
export function watchOpenRequests(): void {
  onOpenRequested(() => inTurn(openRequested)).catch(showAlert);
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
    showAlert(error);
  }
  workspaceStore.setState({ view: { phase: "start" } });
}
