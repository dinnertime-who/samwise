import {
  createComponentRef,
  createElement,
  createId,
  type Editable,
  type ElementKey,
  type IconNodes,
  type Id,
  type SpecElement,
} from "../../../shared/ui-spec/index.ts";
import type { Box } from "./box.ts";
import type { Drop } from "./drop.ts";
import { fixed, setChildren } from "./patch.ts";

/** 캔버스에 그려 넣는 것 */
export type Drawable =
  | { type: "Container" | "Rectangle" | "Ellipse" | "Line" }
  | { type: "Text" | "Button" | "Input" }
  | { type: "Icon"; name: string; nodes: IconNodes }
  | { type: "Component"; componentId: Id };

/** 끌지 않고 누르기만 했을 때의 크기. 나머지는 내용만큼이다. */
const DEFAULT_SIZE: Partial<
  Record<Drawable["type"], { width: number; height?: number }>
> = {
  Container: { width: 200, height: 160 },
  Input: { width: 240 },
};

function base(drawable: Drawable): SpecElement {
  if (drawable.type === "Component") {
    return createComponentRef(drawable.componentId);
  }
  const element = createElement(drawable.type);
  if (element.type === "Container") {
    Object.assign(element.props, { direction: "none", background: "#ffffff" });
  }
  if (element.type === "Icon" && drawable.type === "Icon") {
    Object.assign(element.props, {
      name: drawable.name,
      nodes: drawable.nodes,
    });
  }
  return element;
}

/**
 * 새 요소. `size`는 끌어 그린 크기이고, 누르기만 했으면 null이다. 글자의 높이는 끌어도 내용을
 * 따른다.
 */
export function drawElement(
  drawable: Drawable,
  {
    at,
    size,
    flip = false,
  }: {
    at: Pick<Box, "x" | "y">;
    size: Pick<Box, "width" | "height"> | null;
    flip?: boolean;
  },
): SpecElement {
  const element = base(drawable);
  const { width, height } = size ?? DEFAULT_SIZE[drawable.type] ?? {};
  const keepHeight = drawable.type === "Text";
  Object.assign(element.props, {
    x: Math.round(at.x),
    y: Math.round(at.y),
    ...(width !== undefined && { width: fixed(Math.round(width)) }),
    ...(height !== undefined &&
      !keepHeight && { height: fixed(Math.round(height)) }),
    ...(element.type === "Line" && { flip }),
  });
  return element;
}

/** 새 요소를 그 자리에 넣는다. */
export function insertDrawn<D extends Editable>(
  document: D,
  element: SpecElement,
  { parent, index }: Drop,
): { document: D; key: ElementKey } {
  const key = createId();
  const { spec } = document;
  const children: ElementKey[] = spec.elements[parent]?.children ?? [];
  const added = {
    ...document,
    spec: { ...spec, elements: { ...spec.elements, [key]: element } },
  };
  return {
    key,
    document: setChildren(added, parent, [
      ...children.slice(0, index),
      key,
      ...children.slice(index),
    ]),
  };
}

/**
 * 맨 바깥이 자식을 받지 않는 컴포넌트를 자유 배치 프레임으로 감싼다. 요소 하나짜리 컴포넌트에도
 * 이어서 그릴 수 있게 한다.
 */
export function wrapRoot<D extends Editable>(document: D, box: Box): D {
  const { spec } = document;
  const root = createId();
  const frame = createElement("Container");
  Object.assign(frame.props, {
    direction: "none",
    width: fixed(Math.ceil(box.width)),
    height: fixed(Math.ceil(box.height)),
  });
  frame.children = [spec.root];
  return {
    ...document,
    spec: { root, elements: { ...spec.elements, [root]: frame } },
  };
}
