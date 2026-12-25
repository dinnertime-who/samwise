import {
  type OpenedWorkspace,
  onWorkspaceChanged,
  readSpec,
  reloadWorkspace,
  type WorkspaceChanged,
} from "../../../shared/api/index.ts";
import { errorLine } from "../lib/error-text.ts";
import { editor } from "./editor.ts";
import { epochNow } from "./epoch.ts";
import { loadFonts } from "./fonts.ts";
import {
  closeDocument,
  hasUnsaved,
  leaveDocument,
  settleDocument,
} from "./leave.ts";
import { showStart, toOpenError } from "./open.ts";
import {
  applyChanges,
  buildSession,
  deriveSession,
  findOpenable,
} from "./session.ts";
import { sessionNow, updateSession, workspaceStore } from "./store.ts";

/** 연 워크스페이스의 폴더가 없어졌다. */
async function loseWorkspace(path: string): Promise<void> {
  if (hasUnsaved() && (await settleDocument("lost")) !== "discarded") return;
  await showStart(path, {
    code: "folderMissing",
    message: `폴더를 찾지 못했습니다: ${path}`,
  });
}

/**
 * 연 프로젝트를 열 수 없게 됐다. `left`면 떠난다. `saved`면 고친 내용을 저장했으니 다시
 * 읽어 판단한다. `stay`면 편집을 이어 간다.
 */
async function leaveLostProject(
  projectId: string,
): Promise<"left" | "saved" | "stay"> {
  const state = editor.getState();
  const inside =
    state.phase === "editing" &&
    "projectId" in state.ref &&
    state.ref.projectId === projectId;
  if (inside && hasUnsaved()) {
    const outcome = await settleDocument("lost");
    if (outcome === "saved") return "saved";
    return outcome === "discarded" ? "left" : "stay";
  }
  // 폴더가 이미 없어졌으므로 바꾸지 못하게 막은 동안에도 떠난다.
  return (await leaveDocument("document")) ? "left" : "stay";
}

/** 워크스페이스를 처음부터 다시 읽는다. 읽지 못하면 이유를 알리고 session을 그대로 둔다. */
async function reload(): Promise<void> {
  const before = sessionNow();
  if (!before) return;
  const at = epochNow();
  let opened: OpenedWorkspace;
  try {
    opened = await reloadWorkspace();
  } catch (error) {
    if (toOpenError(error).code === "folderMissing") {
      await loseWorkspace(before.path);
    } else {
      // `workspace.samwise`이 깨진 동안에는 직전에 읽은 내용으로 계속한다.
      workspaceStore.setState({ alert: errorLine(error) });
    }
    return;
  }
  const current = sessionNow();
  if (!current || at !== epochNow()) return;
  const built = buildSession(opened);
  if (!built.ok) {
    workspaceStore.setState({ alert: errorLine(built.error) });
    return;
  }
  const { projectId } = current;
  const kept = !projectId || findOpenable(built.session, projectId);
  if (!kept) {
    const outcome = await leaveLostProject(projectId);
    // 저장하는 동안 파일을 고쳤을 수 있다.
    if (outcome === "saved") return reload();
    if (outcome === "stay") return;
    closeDocument();
  }
  workspaceStore.setState(({ projectMenuRequest }) => ({
    view: {
      phase: "open",
      session: deriveSession({
        ...built.session,
        projectId: kept ? projectId : null,
      }),
    },
    alert: null,
    projectMenuRequest: projectMenuRequest + (kept ? 0 : 1),
  }));
}

async function handle(change: WorkspaceChanged): Promise<void> {
  const session = sessionNow();
  if (!session) return;
  if (change.workspaceMissing) return loseWorkspace(session.path);
  if (change.needsReload) return reload();
  const at = epochNow();
  const files = await Promise.all(change.changed.map(readSpec)).catch(
    () => null,
  );
  if (at !== epochNow()) return;
  if (!files) return reload();
  updateSession((current) => applyChanges(current, files, change.removed));
}

let queue: Promise<unknown> = Promise.resolve();

/** 밖의 변경 처리와 옮기기, 지우기를 온 순서대로 하나씩 한다. */
export function serially<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

function receive(change: WorkspaceChanged): Promise<void> {
  editor.notifyOutside(change);
  // 글꼴은 문서를 다시 읽는 일과 따로다. 늦은 결과는 `loadFonts`가 버린다.
  if (change.fontsChanged && !change.workspaceMissing) void loadFonts();
  const at = epochNow();
  return serially(async () => {
    if (at === epochNow()) await handle(change);
  }).catch((error) => workspaceStore.setState({ alert: errorLine(error) }));
}

/**
 * 지우거나 옮기기 직전처럼 디스크의 지금 모습이 필요할 때 다시 읽는다. 다시 읽으면 Rust가 그
 * 내용을 알린 것으로 삼으므로, 연 문서에도 밖의 변경처럼 알린다.
 */
export function rereadWorkspace(): Promise<void> {
  return receive({
    changed: [],
    removed: [],
    needsReload: true,
    workspaceMissing: false,
    fontsChanged: false,
  });
}

let watching = false;

export function watchChanges(): void {
  if (watching) return;
  watching = true;
  onWorkspaceChanged(receive).catch((error) => {
    watching = false;
    workspaceStore.setState({ alert: errorLine(error) });
  });
}
