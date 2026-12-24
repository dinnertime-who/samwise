/*
 * 변하는 목록 뒤에 이어지는 요소의 세로 위치. 목록의 길이만큼 함께 밀리므로 문서 위에서의
 * 위치 대신 바로 위 요소와의 거리를 본다. '뒤에 이어지는 요소'는 세로로 쌓는 컨테이너에서
 * 목록(또는 목록을 담은 요소)보다 뒤에 놓인 형제와 그 안의 요소다.
 */
import type {
  Box,
  DesignElement,
  Measured,
} from "../../src/shared/inspection/index.ts";
import type { ElementPath } from "../../src/shared/ui-spec/index.ts";
import { type Shown, shownBoxes } from "./shown.ts";

interface Tree {
  elements: Map<ElementPath, DesignElement>;
  parents: Map<ElementPath, ElementPath>;
}

function tree(elements: DesignElement[]): Tree {
  return {
    elements: new Map(elements.map((element) => [element.path, element])),
    parents: new Map(
      elements.flatMap(({ path, children }) =>
        children.map((child) => [child, path] as const),
      ),
    ),
  };
}

/** 변하는 목록을 담은 요소. 목록 자신은 넣지 않는다. */
export function containingLists(
  elements: DesignElement[],
): ReadonlySet<ElementPath> {
  const { parents } = tree(elements);
  const found = new Set<ElementPath>();
  for (const { path, mark } of elements) {
    if (mark !== "dynamicList") continue;
    for (let at = parents.get(path); at; at = parents.get(at)) found.add(at);
  }
  return found;
}

const isVertical = (element: DesignElement) =>
  element.type === "Container" && element.direction === "vertical";

function shifted(elements: DesignElement[]): ReadonlySet<ElementPath> {
  const holds = containingLists(elements);
  const byPath = tree(elements).elements;
  const found = new Set<ElementPath>();
  // 부모가 먼저 오므로 한 번에 안쪽까지 전해진다.
  for (const element of elements) {
    let after = false;
    for (const child of element.children) {
      if (after || found.has(element.path)) found.add(child);
      const list = byPath.get(child)?.mark === "dynamicList";
      after ||= isVertical(element) && (list || holds.has(child));
    }
  }
  return found;
}

export interface Anchor {
  /** 거리를 재는 요소 */
  path: ElementPath;
  design: number;
  actual: number;
}

/** 찾은 요소의 눈에 보이는 자리. 보이는 자리가 없는 컨테이너는 넣지 않는다. */
type Found = Map<ElementPath, Shown>;

/** 요소의 아래 끝. 자리가 없는 요소는 안에 있는 요소의 가장 아래를 쓴다. */
function bottom(path: ElementPath, shape: Tree, found: Found): Anchor | null {
  const own = found.get(path);
  if (own) {
    const end = ({ y, height }: Box) => y + height;
    return { path, design: end(own.design), actual: end(own.actual) };
  }
  const inside = (shape.elements.get(path)?.children ?? []).flatMap(
    (child) => bottom(child, shape, found) ?? [],
  );
  const [first] = inside.sort((a, b) => b.design - a.design);
  if (!first) return null;
  return { ...first, actual: Math.max(...inside.map((end) => end.actual)) };
}

/**
 * 세로로 쌓는 컨테이너에서 앞의 형제 가운데 가장 가까운 것의 아래 끝. 앞의 목록을 찾지
 * 못하면 그 뒤의 거리를 잴 수 없어 null이고, 잴 형제가 없으면 undefined다.
 */
function previous(
  path: ElementPath,
  parent: DesignElement,
  { shape, found }: { shape: Tree; found: Found },
): Anchor | null | undefined {
  if (!isVertical(parent)) return undefined;
  const before = parent.children.slice(0, parent.children.indexOf(path));
  for (const sibling of before.reverse()) {
    const end = bottom(sibling, shape, found);
    if (end) return end;
    if (shape.elements.get(sibling)?.mark === "dynamicList") return null;
  }
  return undefined;
}

function top(path: ElementPath, found: Found): Anchor | undefined {
  const own = found.get(path);
  if (!own) return undefined;
  return { path, design: own.design.y, actual: own.actual.y };
}

/** 바로 위에 있는 요소의 아래 끝, 없으면 감싼 요소의 위 끝 */
function above(path: ElementPath, shape: Tree, found: Found): Anchor | null {
  let at = path;
  let parentPath = shape.parents.get(at);
  while (parentPath !== undefined) {
    const parent = shape.elements.get(parentPath);
    if (!parent) break;
    const sibling = previous(at, parent, { shape, found });
    if (sibling !== undefined) return sibling;
    const outer = top(parentPath, found);
    if (outer) return outer;
    at = parentPath;
    parentPath = shape.parents.get(at);
  }
  return null;
}

/** 밀리는 요소마다 거리를 잴 곳. 잴 수 없으면 null이고, 밀리지 않는 요소는 넣지 않는다. */
export function anchors(
  elements: DesignElement[],
  pairs: { element: DesignElement; design: Measured; actual: Measured }[],
): Map<ElementPath, Anchor | null> {
  const shape = tree(elements);
  const found: Found = new Map(
    pairs.flatMap((pair) => {
      const shown = shownBoxes(pair.element, pair);
      return shown ? [[pair.element.path, shown] as const] : [];
    }),
  );
  return new Map(
    [...shifted(elements)].map((path) => [path, above(path, shape, found)]),
  );
}
