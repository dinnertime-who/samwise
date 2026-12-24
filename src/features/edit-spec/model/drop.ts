import {
  type AcceptsChildren,
  type ElementKey,
  findParent,
  type Spec,
  subtreeKeys,
} from "../../../shared/ui-spec/index.ts";

/** 가리키는 요소의 어디에 놓는지 */
export type DropZone = "before" | "after" | "inside";

export interface Drop {
  parent: ElementKey;
  /** 옮기는 요소를 뺀 자식 목록에서의 자리. `moveElement`의 index다. */
  index: number;
}

/** `inside`를 받는 요소는 가장자리 4분의 1만 앞뒤이고, 아니면 반으로 나눈다. */
export function zoneAt(
  ratio: number,
  { inside, edgeOnly }: { inside: boolean; edgeOnly: boolean },
): DropZone {
  if (edgeOnly) return "inside";
  if (inside) {
    if (ratio < 0.25) return "before";
    return ratio > 0.75 ? "after" : "inside";
  }
  return ratio < 0.5 ? "before" : "after";
}

/**
 * `moving`을 `over`의 `zone`에 놓을 자리. 자기 안이나 지금 자리면 null.
 * `insideIndex`는 안에 놓을 때 옮기는 요소를 뺀 자식 가운데 몇 번째 앞인지다. 없으면 맨 끝.
 */
export function dropAt(
  spec: Spec,
  accepts: AcceptsChildren,
  {
    moving,
    over,
    zone,
    insideIndex,
  }: {
    moving: ElementKey;
    over: ElementKey;
    zone: DropZone;
    insideIndex?: number;
  },
): Drop | null {
  if (subtreeKeys(spec, moving).has(over)) return null;
  const from = findParent(spec, moving);
  const beside = zone === "inside" ? null : findParent(spec, over);
  const parent = zone === "inside" ? over : beside?.parent;
  const element = parent === undefined ? undefined : spec.elements[parent];
  if (!(from && parent !== undefined && element && accepts(element))) {
    return null;
  }
  const rest = (element.children as ElementKey[]).filter(
    (child) => child !== moving,
  );
  let index = insideIndex ?? rest.length;
  if (zone !== "inside") {
    index = rest.indexOf(over) + (zone === "after" ? 1 : 0);
  }
  const unchanged = from.parent === parent && from.index === index;
  return unchanged ? null : { parent, index };
}
