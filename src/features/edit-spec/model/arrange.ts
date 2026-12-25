import {
  type Editable,
  type ElementKey,
  findParent,
  type Spec,
} from "../../../shared/ui-spec/index.ts";
import { type Box, type BoxOf, boundsOf } from "./box.ts";
import { patchAll, setChildren } from "./patch.ts";

export type Alignment =
  "left" | "center" | "right" | "top" | "middle" | "bottom";

export type Order = "front" | "forward" | "backward" | "back";

/** 차례에서 벗어나 x, y에 놓인 요소인지 */
export function isPositioned(spec: Spec, key: ElementKey): boolean {
  const parent = findParent(spec, key)?.parent;
  const outer = parent === undefined ? undefined : spec.elements[parent];
  if (!outer) return false;
  const free = outer.type === "Container" && outer.props.direction === "none";
  return free || Boolean(spec.elements[key]?.props.absolute);
}

const MOVES: Record<Alignment, (box: Box, area: Box) => Partial<Box>> = {
  left: (_, area) => ({ x: area.x }),
  center: (box, area) => ({ x: area.x + (area.width - box.width) / 2 }),
  right: (box, area) => ({ x: area.x + area.width - box.width }),
  top: (_, area) => ({ y: area.y }),
  middle: (box, area) => ({ y: area.y + (area.height - box.height) / 2 }),
  bottom: (box, area) => ({ y: area.y + area.height - box.height }),
};

/** 하나면 부모에, 여럿이면 서로에 맞춘다. 부모가 다른 요소는 함께 맞출 수 없어 그대로 둔다. */
export function alignElements<D extends Editable>(
  document: D,
  keys: readonly ElementKey[],
  { alignment, boxOf }: { alignment: Alignment; boxOf: BoxOf },
): D {
  const { spec } = document;
  const parent = keys[0] && findParent(spec, keys[0])?.parent;
  const placed = keys.flatMap((key) => {
    const box = boxOf(key);
    const together = findParent(spec, key)?.parent === parent;
    return box && together && isPositioned(spec, key) ? [{ key, box }] : [];
  });
  const outer = parent ? boxOf(parent) : null;
  if (placed.length === 0 || !outer) return document;
  const area =
    placed.length > 1
      ? boundsOf(placed.map(({ box }) => box))
      : { x: 0, y: 0, width: outer.width, height: outer.height };
  return patchAll(
    document,
    placed.map(({ key, box }) => {
      const moved = Object.entries(MOVES[alignment](box, area));
      return [
        key,
        Object.fromEntries(moved.map(([axis, at]) => [axis, Math.round(at)])),
      ];
    }),
  );
}

export function nudge<D extends Editable>(
  document: D,
  keys: readonly ElementKey[],
  by: { x: number; y: number },
): D {
  const { elements } = document.spec;
  return patchAll(
    document,
    keys
      .filter((key) => isPositioned(document.spec, key))
      .map((key) => [
        key,
        {
          x: (elements[key]?.props.x ?? 0) + by.x,
          y: (elements[key]?.props.y ?? 0) + by.y,
        },
      ]),
  );
}

function reorder(
  children: ElementKey[],
  moving: ReadonlySet<ElementKey>,
  order: Order,
): ElementKey[] {
  const rest = children.filter((key) => !moving.has(key));
  const mine = children.filter((key) => moving.has(key));
  if (order === "front") return [...rest, ...mine];
  if (order === "back") return [...mine, ...rest];
  const next = [...children];
  const step = order === "forward" ? 1 : -1;
  const walk = order === "forward" ? [...mine].reverse() : mine;
  for (const key of walk) {
    const at = next.indexOf(key);
    const other = next[at + step];
    if (other === undefined || moving.has(other)) continue;
    next[at] = other;
    next[at + step] = key;
  }
  return next;
}

/** 겹치는 차례를 바꾼다. 뒤에 있는 자식이 위에 그려진다. */
export function orderElements<D extends Editable>(
  document: D,
  keys: readonly ElementKey[],
  order: Order,
): D {
  const moving = new Set(keys);
  const parents = new Set(
    keys.flatMap((key) => findParent(document.spec, key)?.parent ?? []),
  );
  let next = document;
  for (const parent of parents) {
    const children: ElementKey[] = next.spec.elements[parent]?.children ?? [];
    next = setChildren(next, parent, reorder(children, moving, order));
  }
  return next;
}
