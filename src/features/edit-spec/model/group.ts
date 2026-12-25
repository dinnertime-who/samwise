import {
  createElement,
  createId,
  type Editable,
  type ElementKey,
  findParent,
} from "../../../shared/ui-spec/index.ts";
import { isPositioned } from "./arrange.ts";
import { boundsOf } from "./box.ts";
import {
  fixed,
  freeProps,
  patchAll,
  patchElement,
  setChildren,
} from "./patch.ts";
import { type Measured, setDirection } from "./stack.ts";

type Grouped<D> = { document: D; key: ElementKey };

/**
 * 같은 부모의 요소들을 새 프레임으로 감싼다. 안에서는 지금 자리를 지키고, 부모가 쌓는 곳이면
 * 프레임이 첫 요소의 차례에 들어간다. 부모가 서로 다르면 null.
 */
export function groupElements<D extends Editable>(
  document: D,
  keys: readonly ElementKey[],
  { boxOf, shownSize }: Measured,
): Grouped<D> | null {
  const { spec } = document;
  const parent = keys[0] && findParent(spec, keys[0])?.parent;
  const items = keys.flatMap((key) => {
    const box = boxOf(key);
    return box && findParent(spec, key)?.parent === parent
      ? [{ key, box }]
      : [];
  });
  if (!parent || items.length === 0 || items.length !== keys.length) {
    return null;
  }
  const bounds = boundsOf(items.map(({ box }) => box));
  const inside = new Set(keys);
  const children: ElementKey[] = spec.elements[parent].children;
  const at = children.findIndex((child) => inside.has(child));
  const key = createId();
  const frame = createElement("Container");
  const positioned = items.every((item) => isPositioned(spec, item.key));
  const flow = spec.elements[parent];
  const free = flow.type === "Container" && flow.props.direction === "none";
  Object.assign(frame.props, {
    direction: "none",
    width: fixed(Math.ceil(bounds.width)),
    height: fixed(Math.ceil(bounds.height)),
    ...(positioned && {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      absolute: !free,
    }),
  });
  frame.children = [...keys];
  const rest = children.filter((child) => !inside.has(child));
  // 맨 위에 있던 것의 자리에 둬야 겹친 다른 요소에 가리지 않는다.
  const last = Math.max(...keys.map((child) => children.indexOf(child)));
  const index = positioned ? last - keys.length + 1 : at;
  const added = {
    ...document,
    spec: { ...spec, elements: { ...spec.elements, [key]: frame } },
  };
  const placed = setChildren(added, parent, [
    ...rest.slice(0, index),
    key,
    ...rest.slice(index),
  ]);
  return {
    key,
    document: patchAll(
      placed,
      items.map((item) => [
        item.key,
        freeProps(
          spec.elements[item.key],
          {
            ...item.box,
            x: item.box.x - bounds.x,
            y: item.box.y - bounds.y,
          },
          shownSize(item.key),
        ),
      ]),
    ),
  };
}

/** 요소들을 감싸고, 놓인 모습대로 쌓는 프레임으로 만든다. */
export function stackElements<D extends Editable>(
  document: D,
  keys: readonly ElementKey[],
  measured: Measured,
): Grouped<D> | null {
  const grouped = groupElements(document, keys, measured);
  if (!grouped) return null;
  const { key } = grouped;
  const boxes = grouped.document.spec.elements;
  // 새 프레임은 아직 그리지 않았으므로 방금 정한 자리를 읽는다.
  const boxOf = (path: ElementKey) => {
    const props = boxes[path]?.props;
    const size = path === key ? props : undefined;
    const drawn = measured.boxOf(path);
    if (size?.width?.mode === "fixed" && size.height?.mode === "fixed") {
      return {
        x: size.x,
        y: size.y,
        width: size.width.value,
        height: size.height.value,
      };
    }
    return drawn && props ? { ...drawn, x: props.x, y: props.y } : null;
  };
  return {
    key,
    document: setDirection(grouped.document, key, {
      measured: { ...measured, boxOf },
    }),
  };
}

/** 프레임을 없애고 자식을 그 자리에 꺼낸다. */
export function ungroupElement<D extends Editable>(
  document: D,
  key: ElementKey,
  { boxOf, shownSize }: Measured,
): { document: D; keys: ElementKey[] } | null {
  const { spec } = document;
  const element = spec.elements[key];
  const found = findParent(spec, key);
  const frame = boxOf(key);
  if (element?.type !== "Container" || !found || !frame) return null;
  const { children } = element;
  const positioned = isPositioned(spec, key);
  const absolute = element.props.absolute;
  const outer: ElementKey[] = spec.elements[found.parent].children;
  const { [key]: _, ...elements } = spec.elements;
  const { [key]: __, ...elementNames } = document.elementNames;
  const removed = {
    ...document,
    elementNames,
    spec: { ...spec, elements },
  };
  const placed = setChildren(removed, found.parent, [
    ...outer.slice(0, found.index),
    ...children,
    ...outer.slice(found.index + 1),
  ]);
  let next = placed;
  for (const child of children) {
    const box = boxOf(child);
    const props =
      positioned && box
        ? {
            ...freeProps(
              elements[child],
              { ...box, x: box.x + frame.x, y: box.y + frame.y },
              shownSize(child),
            ),
            absolute,
          }
        : { x: 0, y: 0, absolute: false };
    next = patchElement(next, child, props);
  }
  return { document: next, keys: children };
}
