import type {
  AppError,
  SpecRef,
  WorkspaceChanged,
} from "../../../../shared/api/index.ts";
import {
  type AnyDocument,
  serializeDocument,
} from "../../../../shared/ui-spec/index.ts";
import { type FilePorts, readOutside, toAppError } from "./read-outside.ts";
import { INITIAL_STATE, reduce } from "./reduce.ts";
import { hasUnsavedWork } from "./transitions.ts";
import type { EditorEvent, EditorState, Effect, Loaded } from "./types.ts";

export const SAVE_DELAY_MS = 500;

export interface EditorPorts extends FilePorts {
  /** `ms` 뒤에 `run`을 한 번 부른다. 돌려준 함수는 취소한다. */
  schedule(ms: number, run: () => void): () => void;
}

export type LeaveResult =
  | { ok: true }
  | { ok: false; reason: "failed"; error: AppError }
  | { ok: false; reason: "conflict" };

export type Resolution = "loadOutside" | "keepMine" | "saveAgain" | "close";

export interface Editor {
  getState(): EditorState;
  subscribe(listener: () => void): () => void;
  /** 저장이 끝날 때마다 저장된 내용을 알린다. 그 문서를 이미 떠났어도 알린다. */
  subscribeSaved(listener: (saved: Loaded) => void): () => void;
  /** 저장하지 않은 내용이 있으면 던진다. `leave`나 `discardAndClose`를 먼저 부른다. */
  open(loaded: Loaded): void;
  /** 형식에 맞지 않거나 연 문서와 id가 다른 문서는 받지 않고 던진다. */
  edit(document: AnyDocument, options?: { coalesceKey?: string }): void;
  endCoalescing(): void;
  undo(): void;
  redo(): void;
  retry(): void;
  resolve(choice: Resolution): void;
  notifyOutside(change: WorkspaceChanged): void;
  /** 저장을 끝낸다. 문서를 닫지는 않는다. */
  leave(): Promise<LeaveResult>;
  discardAndClose(): void;
}

interface Waiter {
  session: number;
  resolve(result: LeaveResult): void;
}

function sameRef(a: SpecRef, b: SpecRef): boolean {
  const key = (ref: SpecRef) =>
    [
      ref.kind,
      "projectId" in ref ? ref.projectId : null,
      "id" in ref ? ref.id : null,
    ].join("/");
  return key(a) === key(b);
}

/** 깨진 파일은 `changed`에 없이 `needsReload`로만 올 수 있다. */
function concerns(change: WorkspaceChanged, ref: SpecRef): boolean {
  return (
    change.needsReload ||
    change.workspaceMissing ||
    [...change.changed, ...change.removed].some((other) => sameRef(other, ref))
  );
}

/** 아직 기다려야 하면 null. */
function leaveResult(state: EditorState, session: number): LeaveResult | null {
  if (state.phase === "closed" || state.session !== session) {
    return { ok: true };
  }
  const { save } = state;
  if (save.type === "saved") return { ok: true };
  if (save.type === "failed") {
    return { ok: false, reason: "failed", error: save.error };
  }
  return save.type === "conflict" && save.readId === null
    ? { ok: false, reason: "conflict" }
    : null;
}

export function createEditor(ports: EditorPorts): Editor {
  let state = INITIAL_STATE;
  let cancelTimer = () => {};
  const listeners = new Set<() => void>();
  const savedListeners = new Set<(saved: Loaded) => void>();
  const waiters = new Set<Waiter>();

  function dispatch(event: EditorEvent): void {
    const step = reduce(state, event);
    if (step.state === state && step.effects.length === 0) return;
    state = step.state;
    for (const effect of step.effects) run(effect);
    for (const listener of listeners) listener();
    settle();
  }

  function settle(): void {
    if (waiters.size === 0) return;
    if (state.phase === "editing" && state.save.type === "waiting") {
      dispatch({ type: "saveNow" });
      return;
    }
    for (const waiter of waiters) {
      const result = leaveResult(state, waiter.session);
      if (!result) continue;
      waiters.delete(waiter);
      waiter.resolve(result);
    }
  }

  async function save(effect: Extract<Effect, { type: "save" }>) {
    const { session, ref, snapshot, expectedHash } = effect;
    let saved: Awaited<ReturnType<FilePorts["save"]>>;
    try {
      saved = await ports.save(ref, snapshot.text, expectedHash);
    } catch (error) {
      dispatch({ type: "saveFailed", session, error: toAppError(error) });
      return;
    }
    dispatch({ type: "saved", session, hash: saved.hash });
    // 버린 저장이 같은 문서를 다시 연 뒤에 닿으면, 새 문서가 아는 디스크는 옛것이다.
    const reopened =
      state.phase === "editing" &&
      state.session !== session &&
      sameRef(state.ref, ref);
    if (reopened) dispatch({ type: "outsideNotified" });
    const { document } = snapshot;
    for (const listener of savedListeners) {
      listener({ ref, ...saved, document });
    }
  }

  async function read(effect: Extract<Effect, { type: "read" }>) {
    const { session, readId, ref, draftText } = effect;
    const result = await readOutside(ports, ref, draftText);
    dispatch({ type: "outsideRead", session, readId, result });
  }

  function run(effect: Effect): void {
    if (effect.type === "save") void save(effect);
    else if (effect.type === "read") void read(effect);
    else {
      cancelTimer();
      cancelTimer =
        effect.type === "startTimer"
          ? ports.schedule(SAVE_DELAY_MS, () =>
              dispatch({ type: "timerElapsed" }),
            )
          : () => {};
    }
  }

  function subscribeTo<T>(set: Set<T>, listener: T): () => void {
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  return {
    getState: () => state,
    subscribe: (listener) => subscribeTo(listeners, listener),
    subscribeSaved: (listener) => subscribeTo(savedListeners, listener),
    open({ ref, hash, document }) {
      if (hasUnsavedWork(state)) {
        throw new Error("저장하지 않은 문서가 열려 있습니다");
      }
      const snapshot = { document, text: serializeDocument(document) };
      dispatch({ type: "open", ref, hash, snapshot });
    },
    edit(document, options) {
      if (
        state.phase === "editing" &&
        document.id !== state.draft.document.id
      ) {
        throw new Error("연 문서가 아닙니다");
      }
      const snapshot = { document, text: serializeDocument(document) };
      const coalesceKey = options?.coalesceKey ?? null;
      dispatch({ type: "edit", snapshot, coalesceKey });
    },
    endCoalescing: () => dispatch({ type: "endCoalescing" }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    retry: () => dispatch({ type: "retry" }),
    resolve: (choice) => dispatch({ type: choice }),
    notifyOutside(change) {
      if (state.phase === "editing" && concerns(change, state.ref)) {
        dispatch({ type: "outsideNotified" });
      }
    },
    leave() {
      // 저장하지 못한 문서를 떠나려 하면 한 번 더 저장해 본다.
      if (state.phase === "editing" && state.save.type === "failed") {
        dispatch({ type: "saveNow" });
      }
      const { session } = state;
      return new Promise((resolve) => {
        waiters.add({ session, resolve });
        settle();
      });
    },
    discardAndClose: () => dispatch({ type: "discard" }),
  };
}
