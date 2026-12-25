import type { UnlistenFn } from "@tauri-apps/api/event";
import { type DragDropEvent, getCurrentWebview } from "@tauri-apps/api/webview";

/** Finder 같은 앱 밖에서 파일이나 폴더를 창으로 끌어올 때. */
export function onFileDrag(
  listener: (event: DragDropEvent) => void,
): Promise<UnlistenFn> {
  return getCurrentWebview().onDragDropEvent(({ payload }) =>
    listener(payload),
  );
}
