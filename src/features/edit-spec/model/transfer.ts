import {
  type AcceptsChildren,
  type Editable,
  type ElementKey,
  moveElement,
} from "../../../shared/ui-spec/index.ts";
import type { Box } from "./box.ts";
import type { Drop } from "./drop.ts";
import { freeProps, patchElement, stackedProps } from "./patch.ts";
import type { ShownSize } from "./stack.ts";

/** 자식을 저마다의 자리에 놓는 요소인지. 놓은 컴포넌트는 원본의 맨 바깥을 본다. */
export type IsFree = (key: ElementKey) => boolean;

/**
 * 요소들을 `destination`으로 옮긴다. 자유 배치로 들어가면 `boxes`의 자리에, 쌓는 곳이면
 * 차례대로 넣는다. `index`는 옮기는 요소를 모두 뺀 자식 가운데의 자리다.
 */
export function transferElements<D extends Editable>(
  document: D,
  boxes: ReadonlyMap<ElementKey, Box>,
  {
    destination,
    accepts,
    isFree,
    shownSize,
  }: {
    destination: Drop;
    accepts: AcceptsChildren;
    isFree: IsFree;
    shownSize: ShownSize;
  },
): D | null {
  const { parent } = destination;
  const moving = new Set(boxes.keys());
  const children: ElementKey[] = document.spec.elements[parent]?.children ?? [];
  const rest = children.filter((child) => !moving.has(child));
  const before = rest[destination.index];
  let next = document;
  for (const [key, box] of boxes) {
    const siblings: ElementKey[] = (
      next.spec.elements[parent]?.children ?? []
    ).filter((child: ElementKey) => child !== key);
    const at = before === undefined ? -1 : siblings.indexOf(before);
    const moved = moveElement(next, key, {
      parent,
      index: at < 0 ? siblings.length : at,
      acceptsChildren: accepts,
    });
    if (!moved.ok) return null;
    const element = moved.document.spec.elements[key];
    next = patchElement(
      moved.document,
      key,
      isFree(parent) ? freeProps(element, box, shownSize(key)) : stackedProps(),
    );
  }
  return next;
}
