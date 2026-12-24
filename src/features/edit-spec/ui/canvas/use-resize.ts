import type { PointerEvent } from "react";
import { useRef } from "react";
import { createId, type ElementPath } from "../../../../shared/ui-spec";
import { parentPath } from "../../model/target.ts";
import { followPointer } from "../follow-pointer.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Layout } from "./geometry.ts";
import type { Side } from "./overlay.tsx";

/** 작업 영역보다 넓어 옆으로 스크롤되는지. 이때 캔버스는 가운데가 아니라 왼쪽에 붙는다. */
function overflows(area: HTMLElement | null): boolean {
  const main = area?.closest("main");
  return main ? main.scrollWidth > main.clientWidth : false;
}

/**
 * 손잡이를 잡은 쪽이 1px 움직일 때 너비가 몇 px 바뀌는지. 가운데에 놓인 요소는 양쪽이
 * 함께 늘어난다. 맨 바깥은 캔버스가 가운데에 둔다.
 */
function growth(
  editor: SpecEditor,
  path: ElementPath,
  area: HTMLElement | null,
): number {
  const parent = parentPath(editor.expansion, path);
  if (parent === null) return overflows(area) ? 1 : 2;
  const element = editor.expansion.spec.elements[parent];
  if (element?.type !== "Container") return 1;
  const { direction, align, justify } = element.props;
  const across = direction === "vertical" ? align : justify;
  return across === "center" ? 2 : 1;
}

/** 손잡이를 끌어 너비를 바꾼다. 한 번 끄는 동안의 변경은 되돌리기 한 단계다. */
export function useResize(
  editor: SpecEditor,
  area: HTMLElement | null,
  scale: number,
) {
  const latest = useRef(editor);
  latest.current = editor;

  return (layout: Layout, side: Side, down: PointerEvent) => {
    down.stopPropagation();
    down.preventDefault();
    const { path } = layout;
    const outward = side === "left" ? -1 : 1;
    const key = `resize:${createId()}`;
    let width = Math.round(layout.rect.width / scale);
    // 끄는 도중에 캔버스가 가운데에서 왼쪽 붙이기로 바뀔 수 있어 움직인 만큼씩 더한다.
    let exact = width;
    let x = down.clientX;
    followPointer(down, {
      move: (event) => {
        const moved = ((event.clientX - x) * outward) / scale;
        x = event.clientX;
        exact += moved * growth(latest.current, path, area);
        const next = Math.max(0, Math.round(exact));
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
