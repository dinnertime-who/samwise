import { resting, stay } from "./transitions.ts";
import type { Editing, Snapshot, Step } from "./types.ts";

export const HISTORY_LIMIT = 200;

/** 저장이나 읽기가 도는 중이거나 겹친 상태면 저장 상태는 그대로 둔다. */
function changed(state: Editing): Step {
  const { type } = state.save;
  const idle = type === "saved" || type === "waiting" || type === "failed";
  return stay(idle ? { ...state, save: resting(state) } : state);
}

export function edit(
  state: Editing,
  snapshot: Snapshot,
  coalesceKey: string | null,
): Step {
  if (snapshot.text === state.draft.text) return stay(state);
  const merges = coalesceKey !== null && coalesceKey === state.coalesceKey;
  const next = { ...state, draft: snapshot, future: [], coalesceKey };
  if (!merges) {
    const past = [...state.past, state.draft].slice(-HISTORY_LIMIT);
    return changed({ ...next, past });
  }
  // 이어 치다가 단계를 시작하기 전 내용으로 돌아오면 그 단계는 없던 것이다.
  if (state.past[state.past.length - 1]?.text === snapshot.text) {
    return changed({
      ...next,
      past: state.past.slice(0, -1),
      coalesceKey: null,
    });
  }
  return changed(next);
}

export function undo(state: Editing): Step {
  const previous = state.past[state.past.length - 1];
  if (!previous) return stay(state);
  return changed({
    ...state,
    draft: previous,
    past: state.past.slice(0, -1),
    future: [state.draft, ...state.future],
    coalesceKey: null,
  });
}

export function redo(state: Editing): Step {
  const [following, ...future] = state.future;
  if (!following) return stay(state);
  return changed({
    ...state,
    draft: following,
    past: [...state.past, state.draft],
    future,
    coalesceKey: null,
  });
}
