import {
  moveComponent,
  type SpecRef,
  saveSpec,
  trashSpec,
} from "../../../shared/api/index.ts";
import {
  type ComponentDocument,
  checkDeletion,
  checkMoveToProject,
  type Id,
  type PageDocument,
  planMoveToWorkspace,
  type ScenarioDocument,
  serializeDocument,
  type WorkspaceContents,
} from "../../../shared/ui-spec/index.ts";
import { errorLine } from "../lib/error-text.ts";
import { type RefKey, refKey } from "../lib/ref-key.ts";
import { rereadWorkspace, serially } from "./changes.ts";
import { contentsOf } from "./contents.ts";
import { editor } from "./editor.ts";
import { epochNow } from "./epoch.ts";
import { closeDocument, leaveDocument, openDocument } from "./leave.ts";
import { applyChanges, applyLoaded, type Session } from "./session.ts";
import { sessionNow, updateSession, workspaceStore } from "./store.ts";

export type ComponentFileRef = Extract<SpecRef, { kind: "component" }>;
export type PageFileRef = { kind: "page"; projectId: Id; id: Id };
export type ScenarioFileRef = { kind: "scenario"; projectId: Id; id: Id };
type FileRef = ComponentFileRef | PageFileRef | ScenarioFileRef;

const CHANGED =
  "그 사이 워크스페이스의 내용이 달라져 멈췄습니다. 다시 확인해 주세요";

function alert(message: string): void {
  workspaceStore.setState({ alert: message });
}

/**
 * 지금 연 프로젝트에 새 파일을 만들고 연다.
 * 만들지 않았거나 열지 못했으면 null이고, 실패한 이유는 알림으로 남긴다.
 */
async function createFile<Kind extends FileRef["kind"]>(
  kind: Kind,
  document: ComponentDocument | PageDocument | ScenarioDocument,
): Promise<{ kind: Kind; projectId: Id; id: Id } | null> {
  const projectId = sessionNow()?.projectId;
  if (!projectId || !(await leaveDocument("document"))) return null;
  const ref = { kind, projectId, id: document.id };
  const at = epochNow();
  try {
    const saved = await saveSpec({
      ref: ref as SpecRef,
      text: serializeDocument(document),
      expectedHash: null,
    });
    if (at !== epochNow()) return null;
    updateSession((session) =>
      applyLoaded(session, { ref: ref as SpecRef, ...saved, document }),
    );
  } catch (error) {
    alert(errorLine(error));
    return null;
  }
  return (await openDocument(ref as SpecRef)) ? ref : null;
}

export function createComponentFile(
  document: ComponentDocument,
): Promise<ComponentFileRef | null> {
  return createFile("component", document);
}

export function createPageFile(
  document: PageDocument,
): Promise<PageFileRef | null> {
  return createFile("page", document);
}

export function createScenarioFile(
  document: ScenarioDocument,
): Promise<ScenarioFileRef | null> {
  return createFile("scenario", document);
}

/** 옮긴 파일은 새 ref, 지운 파일은 null. */
type Replaced = Map<RefKey, SpecRef | null>;

/** 조건이 맞지 않아 실행하지 않는다. */
class Refused extends Error {}

/** 참조를 다시 읽는다. 읽지 못했거나 연 프로젝트가 바뀌었으면 던진다. */
async function reread(): Promise<void> {
  const before = sessionNow();
  await rereadWorkspace();
  const session = sessionNow();
  if (
    !session ||
    !before ||
    session === before ||
    session.path !== before.path ||
    session.projectId !== before.projectId
  ) {
    // 읽지 못한 이유는 다시 읽기가 알림에 남긴다.
    throw new Refused(workspaceStore.getState().alert ?? CHANGED);
  }
}

/** 지금의 session과 내용. */
function current(): { session: Session; contents: WorkspaceContents } {
  const session = sessionNow();
  if (!session) throw new Refused(CHANGED);
  return { session, contents: contentsOf(session, null) };
}

let busy = false;

/**
 * 옮기기와 지우기. 저장을 끝내고 문서를 닫은 채 실행해, 옛 자리로 저장되지 않게 한다.
 * 끝나면 열려 있던 문서를 지금 자리에서 다시 연다.
 */
async function withDocumentClosed(
  task: (replaced: Replaced) => Promise<void>,
): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    if (!(await leaveDocument("document"))) return false;
    const state = editor.getState();
    const open = state.phase === "editing" ? state.ref : null;
    closeDocument();
    const at = epochNow();
    const replaced: Replaced = new Map();
    let done = false;
    try {
      await reread();
      // 다시 읽기도 같은 차례를 쓰므로 `serially` 밖에서 기다린다.
      await serially(() => task(replaced));
      done = true;
    } catch (error) {
      alert(error instanceof Refused ? error.message : errorLine(error));
    }
    const target = open && replaced.get(refKey(open));
    const next = target === undefined ? open : target;
    if (next && at === epochNow() && editor.getState().phase === "closed") {
      await openDocument(next);
    }
    return done;
  } finally {
    busy = false;
  }
}

function loadedOf(ref: FileRef) {
  const loaded = sessionNow()?.documents.get(refKey(ref));
  if (!loaded) throw new Refused(CHANGED);
  return loaded;
}

/** 옮기기 직전의 확인. 워크스페이스로 옮길 때 `ids`는 옮기는 순서다. */
function checkMove(
  contents: WorkspaceContents,
  { ids, from, to }: { ids: Id[]; from: Id | null; to: Id | null },
): boolean {
  if (to !== null) {
    const [id] = ids;
    return (
      ids.length === 1 &&
      id !== undefined &&
      checkMoveToProject(contents, id, to).ok
    );
  }
  const root = ids[ids.length - 1];
  if (from === null || root === undefined) return false;
  const plan = planMoveToWorkspace(contents, { projectId: from, id: root });
  return plan.ok && plan.ids.join() === ids.join();
}

/**
 * `to`가 null이면 지금 연 프로젝트의 컴포넌트를 `ids` 순서대로 워크스페이스로 옮기고,
 * 아니면 워크스페이스 컴포넌트 하나를 그 프로젝트로 옮긴다. 거짓이면 다 옮기지 못했다.
 */
export function moveComponents({
  ids,
  to,
}: {
  ids: Id[];
  to: Id | null;
}): Promise<boolean> {
  return withDocumentClosed(async (replaced) => {
    const { session, contents } = current();
    const from = to === null ? session.projectId : null;
    if (!checkMove(contents, { ids, from, to })) throw new Refused(CHANGED);
    let moved = 0;
    try {
      for (const id of ids) {
        const ref: ComponentFileRef = {
          kind: "component",
          projectId: from,
          id,
        };
        const { hash } = loadedOf(ref);
        const file = await moveComponent({ id, from, to, expectedHash: hash });
        // 앱이 옮긴 것은 바뀜 알림이 오지 않는다.
        updateSession((current) => applyChanges(current, [file], [ref]));
        replaced.set(refKey(ref), file.ref);
        moved += 1;
      }
    } catch (error) {
      if (moved === 0) throw error;
      throw new Refused(
        `컴포넌트 ${ids.length}개 중 ${moved}개만 옮겼습니다. ${errorLine(error)}`,
      );
    }
  });
}

/** 쓰는 곳이 없는 파일을 휴지통으로 옮긴다. 거짓이면 지우지 않았다. */
function trash(ref: FileRef): Promise<boolean> {
  return withDocumentClosed(async (replaced) => {
    const { contents } = current();
    const check = checkDeletion(contents, ref);
    if (!check.ok) throw new Refused(CHANGED);
    const { hash } = loadedOf(ref);
    await trashSpec({ ref, expectedHash: hash });
    updateSession((current) => applyChanges(current, [], [ref]));
    replaced.set(refKey(ref), null);
  });
}

export function trashComponent(ref: ComponentFileRef): Promise<boolean> {
  return trash(ref);
}

export function trashPage(ref: PageFileRef): Promise<boolean> {
  return trash(ref);
}

export function trashScenario(ref: ScenarioFileRef): Promise<boolean> {
  return trash(ref);
}
