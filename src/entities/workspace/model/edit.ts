import type { AnyDocument } from "../../../shared/ui-spec/index.ts";
import type { Resolution } from "./editing/index.ts";
import { editor } from "./editor.ts";

/** 연 문서를 바꾼다. 한 칸에 이어 치는 동안에는 같은 `coalesceKey`를 준다. */
export function editDocument(
  document: AnyDocument,
  options?: { coalesceKey?: string },
): void {
  editor.edit(document, options);
}

export function endCoalescing(): void {
  editor.endCoalescing();
}

export function undoDocument(): void {
  editor.undo();
}

export function redoDocument(): void {
  editor.redo();
}

export function retrySave(): void {
  editor.retry();
}

export function resolveConflict(choice: Resolution): void {
  editor.resolve(choice);
}
