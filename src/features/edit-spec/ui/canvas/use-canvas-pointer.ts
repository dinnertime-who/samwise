import type { MouseEvent, PointerEvent } from "react";
import { useState } from "react";
import type { ElementPath } from "../../../../shared/ui-spec";
import { once } from "../../../../shared/ui-spec/render";
import { deeperPath, pickPath, toggled } from "../../model/selection.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Down, GestureContext } from "./gestures/context.ts";
import { startDraw } from "./gestures/draw.ts";
import { startMarquee } from "./gestures/marquee.ts";
import { startMove } from "./gestures/move.ts";
import { startPan } from "./gestures/pan.ts";

type Pressed = { shiftKey: boolean; metaKey: boolean };

function hitAt(
  context: GestureContext,
  event: { clientX: number; clientY: number },
): ElementPath | null {
  return context.space()?.handle.pathAt(event.clientX, event.clientY) ?? null;
}

/** ⌘는 가장 안쪽을 바로 고른다. */
function picked(
  editor: SpecEditor,
  hit: ElementPath,
  { metaKey }: Pressed,
): ElementPath {
  const [selected = null] = editor.selection;
  return metaKey ? hit : pickPath(editor.expansion, selected, hit);
}

/** 누른 요소를 골랐을 때의 선택. ⇧는 더하거나 뺀다. */
function nextSelection(
  selection: readonly ElementPath[],
  path: ElementPath,
  { shiftKey }: Pressed,
): readonly ElementPath[] {
  if (!shiftKey) return selection.includes(path) ? selection : [path];
  return toggled(selection, path);
}

/** 누른 요소를 고르고 끌면 옮긴다. 빈 곳과 맨 바깥에서 끌면 상자로 고른다. */
function startSelect(context: GestureContext, down: Down): void {
  const editor = context.editor();
  const hit = hitAt(context, down);
  const path = hit && picked(editor, hit, down);
  if (path === null || path === editor.expansion.spec.root) {
    if (!down.shiftKey) editor.select(path);
    startMarquee(context, down);
    return;
  }
  const selection = nextSelection(editor.selection, path, down);
  editor.selectMany(selection);
  if (selection.includes(path)) {
    startMove(context, { down, selection, picked: path });
  }
}

/** 캔버스의 누르기, 두 번 누르기, 끌기. 무엇을 할지는 도구와 누른 곳이 정한다. */
export function useCanvasPointer(
  context: GestureContext,
  { panning }: { panning: boolean },
) {
  const [hover, setHover] = useState<ElementPath | null>(null);

  const onPointerDown = (down: PointerEvent<HTMLElement>) => {
    const { tool } = context;
    const hand = panning || tool.kind === "hand" || down.button === 1;
    if (down.button !== 0 && !hand) return;
    // 초점을 먼저 옮겨, 패널에서 치던 값이 앞의 선택에 들어가게 한다. 작업 영역에 바로 주면
    // 누를 때마다 키보드 초점 표시가 그려진다.
    down.currentTarget.focus({ preventScroll: true });
    down.preventDefault();
    setHover(null);
    if (hand) startPan(context.camera, down);
    else if (tool.kind === "draw") startDraw(context, tool.drawable, down);
    else startSelect(context, down);
  };

  const onDoubleClick = (event: MouseEvent) => {
    if (context.tool.kind !== "select") return;
    const editor = context.editor();
    const hit = hitAt(context, event);
    if (!hit) return;
    const [selected = null] = editor.selection;
    const deeper = deeperPath(editor.expansion, selected, hit);
    if (deeper) editor.select(deeper);
    else if (selected) context.editText(selected, false);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.buttons !== 0) return;
    const hit =
      context.tool.kind === "select" && !panning ? hitAt(context, event) : null;
    setHover(hit && picked(context.editor(), hit, event));
  };

  return {
    hover,
    handlers: {
      onPointerDown: once(onPointerDown),
      onDoubleClick: once(onDoubleClick),
      onPointerMove: once(onPointerMove),
      onPointerLeave: () => setHover(null),
    },
  };
}
