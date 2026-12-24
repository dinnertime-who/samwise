import { useEffect, useRef, useState } from "react";
import {
  SpecFrame,
  type SpecFrameHandle,
} from "../../../shared/ui-spec/render";
import { unresolvedText } from "../lib/labels.ts";
import { handleSpecKey } from "../lib/spec-keys.ts";
import { BlockedDialog } from "./blocked-dialog.tsx";
import { Overlay } from "./canvas/overlay.tsx";
import { useCanvasPointer } from "./canvas/use-canvas-pointer.ts";
import { useLayout } from "./canvas/use-layout.ts";
import { useResize } from "./canvas/use-resize.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

/** 작업 영역의 폭을 채울 때 좌우에 남기는 여백 */
const MARGIN = 48;

/** 작업 영역 안에서 눌렀지만 이 캔버스의 것인 키 */
function useKeys(editor: SpecEditor, area: HTMLElement | null) {
  const latest = useRef(editor);
  latest.current = editor;
  useEffect(() => {
    const main = area?.closest("main");
    if (!main) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.target as Element).closest("dialog, input, select")) return;
      const current = latest.current;
      const handled = handleSpecKey(event, {
        enter: () => current.enter(),
        up: current.up,
        remove: current.remove,
        move: current.move,
      });
      if (handled) event.preventDefault();
    };
    main.addEventListener("keydown", onKeyDown);
    return () => main.removeEventListener("keydown", onKeyDown);
  }, [area]);
}

function useWidth(area: HTMLElement | null): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const main = area?.closest("main");
    if (!main) return;
    const observer = new ResizeObserver(() => setWidth(main.clientWidth));
    observer.observe(main);
    return () => observer.disconnect();
  }, [area]);
  return width;
}

/** 고치는 문서의 실제 모습과 그 위의 선택 표시 */
export function SpecCanvas({
  editor,
  width,
  minHeight,
}: {
  editor: SpecEditor;
  /** "area"면 작업 영역에서 좌우 여백을 뺀 폭, "content"면 내용만큼 */
  width: number | "content" | "area";
  minHeight: number;
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<SpecFrameHandle | null>(null);
  const areaWidth = useWidth(area);
  const layout = useLayout(editor, handle, stage);
  const pointer = useCanvasPointer(editor, handle, stage);
  const resize = useResize(editor, area);
  useKeys(editor, area);
  editor.sizes.current = (path) =>
    handle?.find(path)?.getBoundingClientRect() ?? null;

  const selected = editor.selected
    ? editor.expansion.spec.elements[editor.selected]
    : undefined;
  // 안쪽 요소의 너비는 원본에서 정한다.
  const resizable =
    selected?.props.width.mode === "fixed" && editor.target?.type !== "inner";

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 키는 작업 영역이 받는다
    <div
      ref={setArea}
      tabIndex={-1}
      className="flex min-h-full w-fit min-w-full select-none p-12 outline-none"
      onPointerDown={pointer.onPointerDown}
      onDoubleClick={pointer.onDoubleClick}
    >
      <div ref={setStage} className="relative m-auto">
        <SpecFrame
          ref={setHandle}
          expansion={editor.expansion}
          width={width === "area" ? Math.max(0, areaWidth - MARGIN * 2) : width}
          minHeight={minHeight}
          interactive={false}
          showEmpty
          unresolvedLabel={unresolvedText}
        />
        <div className="pointer-events-none absolute inset-0">
          {layout && (
            <Overlay
              layout={layout}
              onGrab={
                resizable
                  ? (side, event) => resize(layout, side, event)
                  : undefined
              }
            />
          )}
          {pointer.dropLine && (
            <div
              data-drop
              className="absolute bg-design"
              style={pointer.dropLine}
            />
          )}
        </div>
      </div>
      <BlockedDialog editor={editor} />
    </div>
  );
}
