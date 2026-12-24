import { edit, redo, undo } from "./history.ts";
import {
  close,
  keepMine,
  loadOutside,
  notified,
  outsideRead,
  saveAgain,
} from "./outside.ts";
import {
  hasUnsavedWork,
  rest,
  startRead,
  startSave,
  stay,
} from "./transitions.ts";
import type {
  Editing,
  EditorEvent,
  EditorState,
  Effect,
  Step,
} from "./types.ts";

export const INITIAL_STATE: EditorState = {
  phase: "closed",
  session: 0,
  notice: null,
};

/** 저장이 이 오류로 거절되면 밖의 파일을 읽어 판단한다. */
const REJECTIONS = new Set([
  "fileChanged",
  "fileMissing",
  "fileExists",
  "newerFormat",
]);

type EventOf<T extends EditorEvent["type"]> = Extract<EditorEvent, { type: T }>;

type Handlers = {
  [T in Exclude<EditorEvent["type"], "open">]: (
    state: Editing,
    event: EventOf<T>,
  ) => Step;
};

function saveWaiting(state: Editing): Step {
  return state.save.type === "waiting" ? startSave(state) : stay(state);
}

const handlers: Handlers = {
  edit: (state, { snapshot, coalesceKey }) =>
    edit(state, snapshot, coalesceKey),
  endCoalescing: (state) =>
    stay(state.coalesceKey === null ? state : { ...state, coalesceKey: null }),
  undo,
  redo,
  timerElapsed: saveWaiting,
  saveNow: (state) =>
    state.save.type === "failed" ? startSave(state) : saveWaiting(state),
  retry: (state) => {
    const { save } = state;
    if (save.type === "failed") return startSave(state);
    // 지워진 폴더가 돌아왔으면 마지막으로 읽은 해시 그대로 저장된다.
    if (save.type === "conflict" && save.outside.kind === "deleted") {
      return startSave(state, save.readId !== null);
    }
    return stay(state);
  },
  saved: (state, { session, hash }) => {
    const { save } = state;
    if (session !== state.session || save.type !== "saving") return stay(state);
    const next = { ...state, base: { hash, text: save.snapshot.text } };
    return save.recheck ? startRead(next) : rest(next);
  },
  saveFailed: (state, { session, error }) => {
    const { save } = state;
    if (session !== state.session || save.type !== "saving") return stay(state);
    if (save.recheck || REJECTIONS.has(error.code)) return startRead(state);
    return stay({ ...state, save: { type: "failed", error } });
  },
  outsideNotified: notified,
  outsideRead: (state, { session, readId, result }) =>
    session === state.session
      ? outsideRead(state, readId, result)
      : stay(state),
  loadOutside,
  keepMine,
  saveAgain,
  close,
  discard: ({ session }) => stay({ phase: "closed", session, notice: null }),
};

function open(state: EditorState, event: EventOf<"open">): Step {
  if (hasUnsavedWork(state)) return stay(state);
  const { ref, hash, snapshot } = event;
  return stay({
    phase: "editing",
    session: state.session + 1,
    ref,
    draft: snapshot,
    base: { hash, text: snapshot.text },
    past: [],
    future: [],
    coalesceKey: null,
    save: { type: "saved" },
    lastReadId: 0,
  });
}

function apply(state: EditorState, event: EditorEvent): Step {
  if (event.type === "open") return open(state, event);
  if (state.phase === "closed") return stay(state);
  const handler = handlers[event.type] as (
    state: Editing,
    event: EditorEvent,
  ) => Step;
  return handler(state, event);
}

/** 0.5초는 기다리기 시작할 때와 그 동안 내용이 바뀔 때마다 새로 센다. */
function timerEffects(before: EditorState, after: EditorState): Effect[] {
  const waited = before.phase === "editing" && before.save.type === "waiting";
  if (after.phase === "editing" && after.save.type === "waiting") {
    const restart = !waited || before.draft.text !== after.draft.text;
    return restart ? [{ type: "startTimer" }] : [];
  }
  return waited ? [{ type: "cancelTimer" }] : [];
}

export function reduce(state: EditorState, event: EditorEvent): Step {
  const step = apply(state, event);
  return {
    state: step.state,
    effects: [...timerEffects(state, step.state), ...step.effects],
  };
}
