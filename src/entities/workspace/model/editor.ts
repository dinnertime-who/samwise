import { readSpec, saveSpec } from "../../../shared/api/index.ts";
import { createEditor } from "./editing/index.ts";
import { epochNow } from "./epoch.ts";
import { applyLoaded } from "./session.ts";
import { updateSession, workspaceStore } from "./store.ts";

/** 지금 연 문서 하나를 저장하고 되돌리는 것. */
export const editor = createEditor({
  save: (ref, text, expectedHash) => saveSpec({ ref, text, expectedHash }),
  read: readSpec,
  schedule: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});

let openedAt = 0;

/** 문서를 연 워크스페이스를 기억해, 늦게 끝난 저장이 다른 워크스페이스에 담기지 않게 한다. */
export function markOpened(): void {
  openedAt = epochNow();
}

editor.subscribe(() => {
  workspaceStore.setState({ editing: editor.getState() });
});

editor.subscribeSaved((saved) => {
  if (openedAt === epochNow()) {
    updateSession((session) => applyLoaded(session, saved));
  }
});
