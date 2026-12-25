import type {
  Editable,
  ElementKey,
  Size,
  Spec,
} from "../../../shared/ui-spec/index.ts";
import { type Box, type BoxOf, boundsOf } from "./box.ts";
import {
  fixed,
  freeProps,
  patchAll,
  patchElement,
  setChildren,
  stackedProps,
} from "./patch.ts";

export type Direction = "none" | "vertical" | "horizontal";

/** 그려진 크기 규칙. 놓은 컴포넌트가 원본을 따르는 크기를 알 때 쓴다. */
export type ShownSize = (key: ElementKey) => {
  width: Size;
  height: Size;
} | null;

export type Measured = { boxOf: BoxOf; shownSize: ShownSize };

type Placed = { key: ElementKey; box: Box };

const near = (values: number[]) =>
  Math.max(...values) - Math.min(...values) <= 1;

function placedChildren(spec: Spec, key: ElementKey, boxOf: BoxOf): Placed[] {
  const children: ElementKey[] = spec.elements[key]?.children ?? [];
  return children.flatMap((child) => {
    const box = boxOf(child);
    return box ? [{ key: child, box }] : [];
  });
}

/** 자유롭게 놓인 상자들이 이루는 방향, 순서, 간격, 정렬 */
export function inferStack(items: readonly Placed[]) {
  const byX = [...items].sort((a, b) => a.box.x - b.box.x);
  const inRow = byX.every((item, index) => {
    const before = byX[index - 1]?.box;
    return !before || item.box.x >= before.x + before.width - 1;
  });
  const direction =
    items.length > 1 && inRow ? ("horizontal" as const) : ("vertical" as const);
  const row = direction === "horizontal";
  const sorted = row ? byX : [...items].sort((a, b) => a.box.y - b.box.y);
  const gaps = sorted.slice(1).map(({ box }, index) => {
    const before = sorted[index].box;
    return row
      ? box.x - before.x - before.width
      : box.y - before.y - before.height;
  });
  gaps.sort((a, b) => a - b);
  const gap = Math.max(0, Math.round(gaps[Math.floor(gaps.length / 2)] ?? 0));
  const across = sorted.map(({ box }) =>
    row
      ? { start: box.y, size: box.height }
      : { start: box.x, size: box.width },
  );
  let align: "start" | "center" | "end" = "start";
  if (sorted.length > 1 && !near(across.map(({ start }) => start))) {
    if (near(across.map(({ start, size }) => start + size / 2))) {
      align = "center";
    } else if (near(across.map(({ start, size }) => start + size))) {
      align = "end";
    }
  }
  return { direction, gap, align, order: sorted.map(({ key }) => key) };
}

/** 자유 배치 프레임을, 지금 놓인 모습과 가장 비슷하게 쌓는 프레임으로 */
function toStack<D extends Editable>(
  document: D,
  key: ElementKey,
  { direction, measured }: { direction?: Direction; measured: Measured },
): D {
  const items = placedChildren(document.spec, key, measured.boxOf);
  const own = measured.boxOf(key);
  if (items.length === 0 || !own) {
    return patchElement(document, key, { direction: direction ?? "vertical" });
  }
  const found = inferStack(items);
  const bounds = boundsOf(items.map(({ box }) => box));
  const inset = (value: number) => Math.max(0, Math.round(value));
  const element = document.spec.elements[key];
  const border =
    element?.type === "Container" ? (element.props.border?.width ?? 0) * 2 : 0;
  const placed = patchElement(setChildren(document, key, found.order), key, {
    direction: direction ?? found.direction,
    gap: found.gap,
    align: found.align,
    justify: "start",
    width: { mode: "hug" },
    height: { mode: "hug" },
    padding: {
      top: inset(bounds.y),
      right: inset(own.width - border - bounds.x - bounds.width),
      bottom: inset(own.height - border - bounds.y - bounds.height),
      left: inset(bounds.x),
    },
  });
  return patchAll(
    placed,
    found.order.map((child) => [child, stackedProps()]),
  );
}

/** 쌓는 프레임을 자식이 지금 자리에 그대로 있는 자유 배치로 */
function toFree<D extends Editable>(
  document: D,
  key: ElementKey,
  { boxOf, shownSize }: Measured,
): D {
  const { elements } = document.spec;
  const own = boxOf(key);
  const placed = patchElement(document, key, {
    direction: "none",
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    // 자유 배치는 내용만큼의 크기를 알 수 없다.
    ...(own &&
      elements[key]?.props.width?.mode !== "fill" && {
        width: fixed(Math.ceil(own.width)),
      }),
    ...(own && { height: fixed(Math.ceil(own.height)) }),
  });
  return patchAll(
    placed,
    placedChildren(document.spec, key, boxOf).map(({ key: child, box }) => [
      child,
      freeProps(elements[child], box, shownSize(child)),
    ]),
  );
}

/**
 * 컨테이너가 자식을 놓는 방법을 바꾼다. 보이는 모습은 되도록 그대로 둔다. `direction`이
 * 없으면 놓인 모습에서 방향을 고른다.
 */
export function setDirection<D extends Editable>(
  document: D,
  key: ElementKey,
  { direction, measured }: { direction?: Direction; measured: Measured },
): D {
  const element = document.spec.elements[key];
  if (element?.type !== "Container") return document;
  const { direction: now } = element.props;
  if (direction === now) return document;
  if (direction === "none") return toFree(document, key, measured);
  if (now === "none") return toStack(document, key, { direction, measured });
  return patchElement(document, key, { direction: direction ?? now });
}
