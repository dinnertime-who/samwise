import type {
  ElementKey,
  ElementPath,
  Expansion,
} from "../../../shared/ui-spec/index.ts";
import { movableKey } from "./operations.ts";
import { childPaths, parentPath, targetAt } from "./target.ts";
import type { SpecContext } from "./types.ts";

/** 맨 바깥부터 `path`까지 */
export function chainOf(
  expansion: Expansion,
  path: ElementPath,
): ElementPath[] {
  const chain = [path];
  for (
    let outer = parentPath(expansion, path);
    outer !== null;
    outer = parentPath(expansion, outer)
  ) {
    chain.unshift(outer);
  }
  return chain;
}

/**
 * 한 번 눌렀을 때 고르는 요소. 지금 고른 것과 같은 깊이까지만 들어가고, 고른 것이 없으면
 * 맨 바깥 프레임의 바로 안쪽을 고른다.
 */
export function pickPath(
  expansion: Expansion,
  selected: ElementPath | null,
  hit: ElementPath,
): ElementPath {
  const chain = chainOf(expansion, hit);
  const opened = new Set(
    selected ? chainOf(expansion, selected).slice(0, -1) : [],
  );
  for (let index = chain.length - 1; index > 0; index -= 1) {
    if (opened.has(chain[index - 1])) return chain[index];
  }
  return chain[1] ?? hit;
}

/** 두 번 눌렀을 때 고르는 요소. `hit` 쪽으로 한 겹 안이고, 더 들어갈 곳이 없으면 null */
export function deeperPath(
  expansion: Expansion,
  selected: ElementPath | null,
  hit: ElementPath,
): ElementPath | null {
  const chain = chainOf(expansion, hit);
  const at = selected ? chain.indexOf(selected) : -1;
  return chain[at + 1] ?? null;
}

/** 옮기거나 지울 수 있는 요소. 함께 고른 요소의 안쪽 것은 뺀다. 문서 순서다. */
export function movableKeys(
  context: SpecContext,
  selection: readonly ElementPath[],
): ElementKey[] {
  const chosen = new Set(selection);
  const keys = selection.flatMap((path) => {
    const inside = chainOf(context.expansion, path)
      .slice(0, -1)
      .some((outer) => chosen.has(outer));
    const key = movableKey(context, targetAt(context, path));
    return key && !inside ? [key] : [];
  });
  const order = documentOrder(context.expansion);
  return keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** 부모가 먼저 오는 그리는 순서 */
export function documentOrder(
  expansion: Expansion,
  path: ElementPath = expansion.spec.root,
): ElementPath[] {
  return [
    path,
    ...childPaths(expansion, path).flatMap((child) =>
      documentOrder(expansion, child),
    ),
  ];
}

/** 골라 둔 것이면 빼고 아니면 더한다. */
export const toggled = (
  selection: readonly ElementPath[],
  path: ElementPath,
): ElementPath[] =>
  selection.includes(path)
    ? selection.filter((item) => item !== path)
    : [...selection, path];
