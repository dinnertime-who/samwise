import type { ElementKey } from "../../../../../shared/ui-spec";
import type { Box } from "../../../model/box.ts";
import type { Guide } from "../../../model/snap.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import type { Frame, Space } from "../space.ts";

/** 이만큼 가까우면 맞춘다. 화면의 px */
export const REACH = 5;

/** 맞출 상자. 부모와, 옮기지 않는 형제다. */
export function snapBoxes(
  editor: SpecEditor,
  space: Space,
  { parent, moving }: { parent: ElementKey; moving: ReadonlySet<ElementKey> },
): Box[] {
  const outer = space.boxOf(parent);
  const children: ElementKey[] =
    editor.document.spec.elements[parent]?.children ?? [];
  return [
    ...(outer ? [{ ...outer, x: 0, y: 0 }] : []),
    ...children
      .filter((key) => !moving.has(key))
      .flatMap((key) => space.boxOf(key) ?? []),
  ];
}

export function guideFrames(
  space: Space,
  parent: ElementKey,
  guides: readonly Guide[],
): Frame[] {
  const thickness = 1 / space.zoom;
  return guides.flatMap(({ axis, at, from, to }) => {
    const box =
      axis === "x"
        ? {
            x: at - thickness / 2,
            y: from,
            width: thickness,
            height: to - from,
          }
        : {
            x: from,
            y: at - thickness / 2,
            width: to - from,
            height: thickness,
          };
    return space.frameIn(parent, box) ?? [];
  });
}
