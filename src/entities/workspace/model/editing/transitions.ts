import type {
  Editing,
  EditorState,
  SaveStatus,
  Snapshot,
  Step,
} from "./types.ts";

export function stay(state: EditorState): Step {
  return { state, effects: [] };
}

export function isClean({ draft, base }: Editing): boolean {
  return draft.text === base.text;
}

/** 버리면 안 되는 것이 남았는지. 참이면 다른 문서를 열 수 없다. */
export function hasUnsavedWork(state: EditorState): boolean {
  if (state.phase === "closed" || state.save.type === "saved") return false;
  return !(state.save.type === "checking" && isClean(state));
}

/** 진행 중인 입출력이 없을 때의 상태. */
export function resting(state: Editing): SaveStatus {
  return isClean(state) ? { type: "saved" } : { type: "waiting" };
}

export function rest(state: Editing): Step {
  return stay({ ...state, save: resting(state) });
}

/** `state.base.hash`를 기대 해시로 지금 내용을 저장한다. */
export function startSave(state: Editing, recheck = false): Step {
  const { session, ref, draft, base } = state;
  return {
    state: { ...state, save: { type: "saving", snapshot: draft, recheck } },
    effects: [
      {
        type: "save",
        session,
        ref,
        snapshot: draft,
        expectedHash: base.hash,
      },
    ],
  };
}

/** 밖의 파일을 읽는다. 겹친 상태면 고를 것을 그대로 보여준 채 읽는다. */
export function startRead(state: Editing): Step {
  const { session, ref, draft, save } = state;
  const readId = state.lastReadId + 1;
  const next: SaveStatus =
    save.type === "conflict"
      ? { ...save, readId }
      : { type: "checking", readId };
  return {
    state: { ...state, save: next, lastReadId: readId },
    effects: [{ type: "read", session, readId, ref, draftText: draft.text }],
  };
}

/** 밖의 내용을 문서로 삼는다. 되돌리기 기록은 지운다. */
export function adopt(
  state: Editing,
  outside: { hash: string; snapshot: Snapshot },
): Editing {
  return {
    ...state,
    draft: outside.snapshot,
    base: { hash: outside.hash, text: outside.snapshot.text },
    past: [],
    future: [],
    coalesceKey: null,
    save: { type: "saved" },
  };
}
