import type { SpecRef } from "../../../shared/api/index.ts";
import { refKey } from "../lib/ref-key.ts";
import { duplicateComponents } from "./contents.ts";
import { hasUnsavedWork } from "./editing/index.ts";
import { editor, markOpened } from "./editor.ts";
import type { Session } from "./session.ts";
import {
  type LeaveChoice,
  type LeaveIntent,
  type LeavePrompt,
  sessionNow,
  workspaceStore,
} from "./store.ts";

export type LeaveOutcome = "saved" | "discarded" | null;

function ask(
  intent: LeaveIntent,
  error: LeavePrompt["error"],
): Promise<LeaveChoice> {
  return new Promise((resolve) => {
    workspaceStore.setState({
      leavePrompt: {
        intent,
        error,
        answer: (choice) => {
          workspaceStore.setState({ leavePrompt: null });
          resolve(choice);
        },
      },
    });
  });
}

async function run(intent: LeaveIntent): Promise<LeaveOutcome> {
  for (;;) {
    const result = await editor.leave();
    if (result.ok) return "saved";
    const error = result.reason === "failed" ? result.error : null;
    const choice = await ask(intent, error);
    if (choice === "discard") {
      editor.discardAndClose();
      return "discarded";
    }
    if (choice === "cancel") return null;
    // 저장하지 못한 것은 `leave`가 다시 저장해 본다. 지워진 파일은 여기서 시도한다.
    if (result.reason === "conflict") editor.retry();
  }
}

let leaving = false;

/**
 * 문서를 떠나는 길은 모두 이 함수를 거친다. 저장을 끝내고, 못 하면 사용자에게 묻는다.
 * null이면 떠나지 않는다.
 */
export async function settleDocument(
  intent: LeaveIntent,
): Promise<LeaveOutcome> {
  // 프로젝트와 워크스페이스를 바꾸는 길은 모두 'switch'로 여기를 지난다.
  if (intent === "switch" && workspaceStore.getState().switchBlock) return null;
  if (leaving) return null;
  leaving = true;
  try {
    return await run(intent);
  } finally {
    leaving = false;
  }
}

/** 묻지 않고 저장을 끝내 본다. 거짓이면 저장하지 못한 내용이 남았다. */
export async function trySave(): Promise<boolean> {
  return (await editor.leave()).ok;
}

/** 저장하지 못한 내용이 남아 있는지. */
export function hasUnsaved(): boolean {
  return hasUnsavedWork(editor.getState());
}

/** 거짓이면 지금 자리에 남아야 한다. 문서를 닫지는 않는다. */
export async function leaveDocument(
  intent: LeaveIntent = "switch",
): Promise<boolean> {
  return (await settleDocument(intent)) !== null;
}

/** `leaveDocument`가 참인 뒤에만 부른다. */
export function closeDocument(): void {
  editor.discardAndClose();
  dismissCloseNotice();
}

/** 문서가 밖의 변경 때문에 닫혔다는 알림을 치운다. */
export function dismissCloseNotice(): void {
  const state = editor.getState();
  if (state.phase === "closed") {
    workspaceStore.setState({ dismissedNotice: state.notice });
  }
}

/** 워크스페이스와 지금 프로젝트에서 id가 겹친 컴포넌트는 어느 쪽도 열지 않는다. */
function isDuplicated(session: Session, ref: SpecRef): boolean {
  if (ref.kind !== "component") return false;
  const { projectId, id } = ref;
  const inScope = projectId === null || projectId === session.projectId;
  return inScope && duplicateComponents(session).some((item) => item.id === id);
}

/** 앞의 문서를 저장한 뒤 연다. 거짓이면 열지 않았다. */
export async function openDocument(ref: SpecRef): Promise<boolean> {
  const state = editor.getState();
  if (state.phase === "editing" && refKey(state.ref) === refKey(ref)) {
    return true;
  }
  if (!(await leaveDocument("document"))) return false;
  const session = sessionNow();
  const loaded = session?.documents.get(refKey(ref));
  if (!session || !loaded || isDuplicated(session, ref)) return false;
  editor.discardAndClose();
  markOpened();
  editor.open(loaded);
  return true;
}
