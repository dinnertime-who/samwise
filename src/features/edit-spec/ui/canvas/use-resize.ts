import type { PointerEvent } from "react";
import { useRef } from "react";
import { createId, type ElementPath } from "../../../../shared/ui-spec";
import { parentPath } from "../../model/target.ts";
import { followPointer } from "../follow-pointer.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Layout } from "./geometry.ts";
import type { Side } from "./overlay.tsx";

/**
 * 손잡이를 잡은 쪽이 1px 움직일 때 너비가 몇 px 바뀌는지. 가운데에 놓인 요소는 양쪽이
 * 함께 늘어난다. 맨 바깥은 캔버스가 가운데에 둔다.
 */
function growth(editor: SpecEditor, path: ElementPath): number {
  const parent = parentPath(editor.expansion, path);
  if (parent === null) return 2;
  const element = editor.expansion.spec.elements[parent];
  if (element?.type !== "Container") return 1;
  const { direction, align, justify } = element.props;
  const across = direction === "vertical" ? align : justify;
  return across === "center" ? 2 : 1;
}

/** 손잡이를 끌어 너비를 바꾼다. 한 번 끄는 동안의 변경은 되돌리기 한 단계다. */
export function useResize(editor: SpecEditor) {
  const latest = useRef(editor);
  latest.current = editor;

  return (layout: Layout, side: Side, down: PointerEvent) => {
    down.stopPropagation();
    down.preventDefault();
    const { path } = layout;
    const factor = growth(editor, path) * (side === "left" ? -1 : 1);
    const key = `resize:${createId()}`;
    const start = Math.round(layout.rect.width);
    let width = start;
    followPointer(down, {
      move: (event) => {
        const dx = event.clientX - down.clientX;
        const next = Math.max(0, Math.round(start + dx * factor));
        if (next === width) return;
        width = next;
        const size = { mode: "fixed" as const, value: width };
        const at = latest.current.at(path);
        if (at.target?.type === "placement") at.setWidth(size, key);
        else at.setProps({ width: size }, key);
      },
      end: () => latest.current.endTyping(),
    });
  };
}
