import type { MouseEvent, PointerEvent } from "react";
import { useState } from "react";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import type { Rect } from "../../model/measure.ts";
import { movableKey } from "../../model/operations.ts";
import { clickPath, targetAt } from "../../model/target.ts";
import { followPointer } from "../follow-pointer.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { type CanvasDrop, canvasDrop } from "./drop-target.ts";

/**
 * 캔버스의 누르기, 두 번 누르기, 끌어 옮기기. 한 번 누르면 들어가지 않은 가장 바깥을,
 * 두 번 누르면 한 겹 안을 고른다. 빈 곳을 누르면 선택을 푼다.
 */
export function useCanvasPointer(
  editor: SpecEditor,
  handle: SpecFrameHandle | null,
  stage: Element | null,
) {
  const [dropLine, setDropLine] = useState<Rect | null>(null);

  const onPointerDown = (down: PointerEvent<HTMLElement>) => {
    if (down.button !== 0 || !(handle && stage)) return;
    // 초점을 먼저 옮겨, 패널에서 치던 값이 앞의 선택에 들어가게 한다. 작업 영역에 바로 주면
    // 누를 때마다 키보드 초점 표시가 그려진다.
    down.currentTarget.focus({ preventScroll: true });
    down.preventDefault();
    const hit = handle.pathAt(down.clientX, down.clientY);
    const path = hit && clickPath(editor.expansion, editor.selected, hit);
    editor.select(path);
    const key = movableKey(editor, targetAt(editor, path));
    if (!key) return;
    let found: CanvasDrop | null = null;
    followPointer(down, {
      move: (event) => {
        const origin = stage.getBoundingClientRect();
        const pointing = { editor, handle, origin, moving: key, point: event };
        found = canvasDrop(pointing);
        setDropLine(found?.line ?? null);
      },
      end: (moved) => {
        setDropLine(null);
        if (moved && found) editor.drop(key, found.destination);
      },
    });
  };

  const onDoubleClick = (event: MouseEvent) => {
    const hit = handle?.pathAt(event.clientX, event.clientY);
    if (hit) editor.enter(hit);
  };

  return { onPointerDown, onDoubleClick, dropLine };
}
