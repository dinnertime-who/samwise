import { redoDocument, undoDocument } from "../entities/workspace";
import { modalOpen } from "../shared/lib/overlay";

const TYPING = "input, textarea, [contenteditable]";

/** ⌘Z와 ⇧⌘Z는 지금 연 문서를 되돌린다. 입력칸에서는 입력칸의 되돌리기를 쓴다. */
export function bindUndoKeys(): void {
  window.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest(TYPING) || modalOpen()) return;
    event.preventDefault();
    if (event.shiftKey) redoDocument();
    else undoDocument();
  });
}
