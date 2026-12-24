import {
  adopt,
  isClean,
  rest,
  startRead,
  startSave,
  stay,
} from "./transitions.ts";
import type {
  CloseNotice,
  Editing,
  Outside,
  OutsideChanged,
  ReadResult,
  Step,
} from "./types.ts";

export function notified(state: Editing): Step {
  const { save } = state;
  if (save.type !== "saving") return startRead(state);
  return stay({ ...state, save: { ...save, recheck: true } });
}

function closeWith(state: Editing, notice: CloseNotice): Step {
  return stay({ phase: "closed", session: state.session, notice });
}

function conflict(state: Editing, outside: Outside): Step {
  return stay({
    ...state,
    save: { type: "conflict", outside, readId: null },
  });
}

/** 고치지 않은 문서를 읽던 중이면 참. 겹친 문서는 고르기 전까지 겹친 상태다. */
function replaceable(state: Editing): boolean {
  return state.save.type === "checking" && isClean(state);
}

function outsideChanged(state: Editing, outside: OutsideChanged): Step {
  const { hash, snapshot } = outside;
  if (snapshot.text === state.draft.text) {
    const base = { hash, text: snapshot.text };
    return rest({ ...state, base });
  }
  if (snapshot.text === state.base.text) {
    return rest({ ...state, base: { ...state.base, hash } });
  }
  if (replaceable(state)) return stay(adopt(state, outside));
  return conflict(state, outside);
}

function readError(
  state: Editing,
  result: Extract<ReadResult, { kind: "error" }>,
): Step {
  const { save } = state;
  if (save.type === "conflict") {
    return stay({ ...state, save: { ...save, readId: null } });
  }
  if (isClean(state)) return rest(state);
  return stay({ ...state, save: { type: "failed", error: result.error } });
}

export function outsideRead(
  state: Editing,
  readId: number,
  result: ReadResult,
): Step {
  const { save, ref } = state;
  const expected =
    (save.type === "checking" || save.type === "conflict") &&
    save.readId === readId;
  if (!expected) return stay(state);
  if (result.kind === "error") return readError(state, result);
  if (result.kind === "changed") return outsideChanged(state, result);
  if (!replaceable(state)) return conflict(state, result);
  return closeWith(
    state,
    result.kind === "deleted"
      ? { ref, reason: "deleted" }
      : { ref, reason: "broken", outside: result },
  );
}

export function loadOutside(state: Editing): Step {
  const { save } = state;
  if (save.type !== "conflict" || save.outside.kind !== "changed") {
    return stay(state);
  }
  const loaded = adopt(state, save.outside);
  // 다시 읽는 중이었으면 그 결과를 놓치지 않는다.
  return stay(
    save.readId === null
      ? loaded
      : { ...loaded, save: { type: "checking", readId: save.readId } },
  );
}

export function keepMine(state: Editing): Step {
  const { save } = state;
  if (save.type !== "conflict" || save.outside.kind === "deleted") {
    return stay(state);
  }
  const { outside } = save;
  if (outside.hash === null) return stay(state);
  const text = outside.kind === "changed" ? outside.snapshot.text : null;
  const base = { hash: outside.hash, text };
  return startSave({ ...state, base }, save.readId !== null);
}

export function saveAgain(state: Editing): Step {
  const { save } = state;
  if (save.type !== "conflict" || save.outside.kind !== "deleted") {
    return stay(state);
  }
  const base = { hash: null, text: null };
  return startSave({ ...state, base }, save.readId !== null);
}

export function close(state: Editing): Step {
  const { save, session } = state;
  if (save.type !== "conflict" || save.outside.kind !== "deleted") {
    return stay(state);
  }
  return stay({ phase: "closed", session, notice: null });
}
