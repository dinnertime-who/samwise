import { useEffect, useMemo, useRef, useState } from "react";
import type { ElementPath } from "../../../shared/ui-spec";
import {
  SpecFrame,
  type SpecFrameHandle,
} from "../../../shared/ui-spec/render";
import { unresolvedText } from "../lib/labels.ts";
import type { CanvasShortcut } from "../lib/shortcuts.ts";
import { boundsOf } from "../model/box.ts";
import { drawing, SELECT, type Tool } from "../model/tool.ts";
import { BlockedDialog } from "./blocked-dialog.tsx";
import { Distances } from "./canvas/distances.tsx";
import type { GestureContext, Preview } from "./canvas/gestures/context.ts";
import { Overlay } from "./canvas/overlay.tsx";
import { createSpace } from "./canvas/space.ts";
import { editableText, TextEditor } from "./canvas/text-editor.tsx";
import { Toolbar } from "./canvas/toolbar.tsx";
import { type Camera, useCamera } from "./canvas/use-camera.ts";
import { useCanvasKeys } from "./canvas/use-canvas-keys.ts";
import { useCanvasPointer } from "./canvas/use-canvas-pointer.ts";
import { useMarks } from "./canvas/use-marks.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

/** 맨 바깥의 너비가 '채우기'인 컴포넌트를 그리는 폭 */
const AREA_WIDTH = 640;

/** 선택한 것이 없거나 하나도 그리지 않았을 때 배율을 맞출 상자 */
type Content = { width: number; height: number };

const TOOLS: Partial<Record<CanvasShortcut, Tool>> = {
  select: SELECT,
  hand: { kind: "hand" },
  frame: drawing({ type: "Container" }),
  rectangle: drawing({ type: "Rectangle" }),
  ellipse: drawing({ type: "Ellipse" }),
  line: drawing({ type: "Line" }),
  text: drawing({ type: "Text" }),
  button: drawing({ type: "Button" }),
  input: drawing({ type: "Input" }),
};

const contentOf = (handle: SpecFrameHandle): Content => ({
  width: handle.host.offsetWidth,
  height: handle.host.offsetHeight,
});

/** 처음 그렸을 때와 화면 크기를 바꿨을 때 전체가 보이게 맞춘다. */
function useInitialFit(
  camera: Camera,
  handle: SpecFrameHandle | null,
  { area, sizeKey }: { area: HTMLElement | null; sizeKey: string },
): boolean {
  const [fitted, setFitted] = useState<string | null>(null);
  useEffect(() => {
    if (!(handle && area) || fitted === sizeKey) return;
    const fitNow = () => {
      const content = contentOf(handle);
      if (area.clientWidth === 0 || content.width === 0) return;
      camera.fit({ x: 0, y: 0, ...content });
      setFitted(sizeKey);
    };
    fitNow();
    const observer = new ResizeObserver(fitNow);
    observer.observe(handle.host);
    observer.observe(area);
    return () => observer.disconnect();
  }, [camera, handle, area, sizeKey, fitted]);
  return fitted !== null;
}

/** 고치는 문서를 그리는 끝없는 작업 영역. 그리기, 고르기, 옮기기, 확대를 여기서 한다. */
export function SpecCanvas({
  editor,
  width,
  minHeight,
  paper = false,
}: {
  editor: SpecEditor;
  /** "area"면 정해 둔 폭, "content"면 내용만큼 */
  width: number | "content" | "area";
  minHeight: number;
  /** 그린 것이 화면 하나라 흰 바탕을 둔다. */
  paper?: boolean;
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<SpecFrameHandle | null>(null);
  const [tool, setTool] = useState<Tool>(SELECT);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [typing, setTyping] = useState<{
    path: ElementPath;
    fresh: boolean;
  } | null>(null);
  const camera = useCamera(area);
  const latest = useRef(editor);
  latest.current = editor;

  const space = () =>
    handle && area
      ? createSpace(latest.current, handle, {
          area,
          zoom: camera.current().zoom,
        })
      : null;
  editor.boxes.current = (path) => space()?.boxOf(path) ?? null;

  const context: GestureContext = {
    editor: () => latest.current,
    space,
    camera,
    tool,
    setTool,
    show: setPreview,
    // 방금 그린 요소는 다음에 그릴 때 생기므로, 글자를 고칠 수 있는지는 그때 본다.
    editText: (path, fresh) => setTyping({ path, fresh }),
  };

  const fitAll = () => {
    if (handle) camera.fit({ x: 0, y: 0, ...contentOf(handle) });
  };
  const fitSelection = () => {
    const now = space();
    const root = editor.expansion.spec.root;
    const boxes = editor.selection.flatMap((path) => {
      const center = now?.clientCenter(path);
      const size = now?.boxOf(path);
      const at = center && now?.pointIn(root, center);
      return at && size
        ? [{ ...size, x: at.x - size.width / 2, y: at.y - size.height / 2 }]
        : [];
    });
    if (boxes.length > 0) camera.fit(boundsOf(boxes), 4);
  };
  const views: Partial<Record<CanvasShortcut, () => void>> = {
    zoomIn: camera.zoomIn,
    zoomOut: camera.zoomOut,
    zoomFull: () => camera.zoomTo(1),
    zoomFit: fitAll,
    zoomSelection: fitSelection,
  };

  const held = useCanvasKeys(area, {
    editor,
    onCanvas: (shortcut) => {
      const next = TOOLS[shortcut];
      if (next) setTool(next);
      views[shortcut]?.();
    },
    onEnter: () => {
      const { selected } = editor;
      const element = selected && editor.expansion.spec.elements[selected];
      if (!element || !editableText(element)) return false;
      setTyping({ path: selected, fresh: false });
      return true;
    },
    onEscape: () => {
      if (tool.kind === "select") return false;
      setTool(SELECT);
      return true;
    },
  });
  const pointer = useCanvasPointer(context, { panning: held.space });
  const marks = useMarks(
    { selection: editor.selection, hover: pointer.hover },
    handle,
    space,
  );
  const fitted = useInitialFit(camera, handle, {
    area,
    sizeKey: `${width}:${minHeight}`,
  });

  // 배율과 표시만 바뀔 때는 문서를 다시 그리지 않는다.
  const { expansion } = editor;
  const drawn = useMemo(
    () => (
      <SpecFrame
        ref={setHandle}
        expansion={expansion}
        width={width === "area" ? AREA_WIDTH : width}
        minHeight={minHeight}
        interactive={false}
        showEmpty
        unresolvedLabel={unresolvedText}
      />
    ),
    [expansion, width, minHeight],
  );

  /** 그리기만 하고 아무것도 적지 않은 텍스트는 남기지 않는다. */
  const finishTyping = (text: string) => {
    const now = latest.current;
    now.endTyping();
    setTyping(null);
    if (typing?.fresh && text.trim() === "") now.at(typing.path).remove();
  };

  const { view } = camera;
  let cursor = "cursor-default";
  if (tool.kind === "draw") cursor = "cursor-crosshair";
  if (tool.kind === "hand" || held.space) cursor = "cursor-grab";
  const now = held.alt && editor.selected ? space() : null;

  return (
    <div
      ref={setArea}
      data-canvas
      tabIndex={-1}
      className={`relative h-full w-full select-none overflow-hidden outline-none ${cursor}`}
      {...pointer.handlers}
    >
      <div
        className={`absolute top-0 left-0 w-max origin-top-left ${paper ? "bg-background" : ""}`}
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
          visibility: fitted ? undefined : "hidden",
        }}
      >
        {drawn}
      </div>
      <div className="pointer-events-none absolute inset-0">
        {fitted && !typing && (
          <Overlay
            editor={editor}
            context={context}
            marks={marks}
            preview={preview}
            zoom={view.zoom}
            grabbable={tool.kind === "select" && !held.space}
          />
        )}
        {now && editor.selected && (
          <Distances editor={editor} space={now} path={editor.selected} />
        )}
        {typing &&
          handle &&
          editableText(expansion.spec.elements[typing.path]) && (
            <TextEditor
              key={typing.path}
              editor={editor}
              handle={handle}
              space={space}
              path={typing.path}
              onDone={finishTyping}
            />
          )}
      </div>
      <Toolbar
        editor={editor}
        tool={tool}
        onTool={setTool}
        camera={camera}
        onFit={fitAll}
      />
      <BlockedDialog editor={editor} />
    </div>
  );
}
