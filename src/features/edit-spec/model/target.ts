import {
  type ElementOrigin,
  type ElementPath,
  type Expansion,
  type Id,
  type LibraryComponent,
  resolveComponent,
} from "../../../shared/ui-spec/index.ts";
import type { SpecContext, Target } from "./types.ts";

/*
 * ElementPath의 글자로는 부모를 알 수 없다. 컨테이너는 경로에 들지 않고, 놓은 컴포넌트에
 * 넣은 자식의 경로는 그 자리의 아래가 아니다. 부모는 펼친 스펙의 children에서, 어느
 * 컴포넌트의 안쪽인지는 origins의 placements에서 읽는다.
 */

export function hasPath({ spec }: Expansion, path: ElementPath): boolean {
  return Object.keys(spec.elements).includes(path);
}

function originOf(
  expansion: Expansion,
  path: ElementPath,
): ElementOrigin | undefined {
  return expansion.origins[path];
}

export function childPaths(
  { spec }: Expansion,
  path: ElementPath,
): ElementPath[] {
  const element = spec.elements[path];
  return element?.type === "Container" ? element.children : [];
}

/** 맨 바깥의 위는 null */
export function parentPath(
  expansion: Expansion,
  path: ElementPath,
): ElementPath | null {
  const parent = Object.keys(expansion.spec.elements).find((candidate) =>
    childPaths(expansion, candidate).includes(path),
  );
  return parent ?? null;
}

/** 선택한 것이 안쪽에 있어, 들어가 있는 놓은 자리들 */
export function enteredPaths(
  expansion: Expansion,
  selected: ElementPath | null,
): Set<ElementPath> {
  const placements = selected
    ? (originOf(expansion, selected)?.placements ?? [])
    : [];
  return new Set(
    placements.map(({ path }) => path).filter((path) => path !== selected),
  );
}

/** 들어가지 않은 가장 바깥 자리. 모두 들어갔으면 `hit`. */
export function clickPath(
  expansion: Expansion,
  selected: ElementPath | null,
  hit: ElementPath,
): ElementPath {
  const entered = enteredPaths(expansion, selected);
  const closed = originOf(expansion, hit)?.placements.find(
    ({ path }) => !entered.has(path),
  );
  return closed?.path ?? hit;
}

/**
 * 선택한 놓은 컴포넌트에서 `hit` 쪽으로 한 겹 안. `hit`이 없으면 첫 안쪽 요소다.
 * 들어갈 곳이 없으면 null.
 */
export function enterPath(
  expansion: Expansion,
  selected: ElementPath | null,
  hit?: ElementPath | null,
): ElementPath | null {
  if (!selected) return null;
  const inside = (path: ElementPath) =>
    originOf(expansion, path)?.placements.some(
      (placement) => placement.path === selected,
    ) ?? false;
  if (!hit) return childPaths(expansion, selected).find(inside) ?? null;
  if (hit === selected || !inside(hit)) return null;
  const placements = originOf(expansion, hit)?.placements ?? [];
  const deeper = placements
    .slice(placements.map(({ path }) => path).lastIndexOf(selected) + 1)
    .find(({ path }) => path !== selected);
  return deeper?.path ?? hit;
}

/** 요소 목록과 캔버스에서 지금 고를 수 있는 자식 */
export function visibleChildren(
  expansion: Expansion,
  entered: ReadonlySet<ElementPath>,
  path: ElementPath,
): ElementPath[] {
  return childPaths(expansion, path).filter((child) =>
    originOf(expansion, child)?.placements.every(
      (placement) => placement.path === child || entered.has(placement.path),
    ),
  );
}

/** 지금 연 프로젝트에서 쓰는 그 id의 컴포넌트 */
export function componentOf(
  { library, host }: SpecContext,
  id: Id,
): LibraryComponent | null {
  const found = resolveComponent(library, id, {
    from: host.owner,
    projectId: host.projectId,
  });
  return found.ok ? found.component : null;
}

const isSingle = (component: LibraryComponent | null) =>
  component !== null &&
  Object.keys(component.document.spec.elements).length === 1;

/** 경로가 문서의 요소 하나(직접 가진 것이나 놓은 자리)를 가리키면 그 키는 경로와 같다. */
function ownTarget(context: SpecContext, path: ElementPath): Target | null {
  const element = context.document.spec.elements[path];
  const expanded = context.expansion.spec.elements[path];
  if (!element || !expanded) return null;
  if (element.type !== "Component") {
    return { type: "own", path, key: path, element };
  }
  const component = componentOf(context, element.props.componentId);
  return {
    type: "placement",
    path,
    key: path,
    element,
    component,
    single: isSingle(component),
  };
}

export function targetAt(
  context: SpecContext,
  path: ElementPath | null,
): Target | null {
  const { expansion } = context;
  if (!path || !hasPath(expansion, path)) return null;
  const origin = originOf(expansion, path);
  const outer = origin?.placements[0];
  if (!origin || !outer || outer.path === path) {
    return ownTarget(context, path);
  }
  const element = expansion.spec.elements[path];
  const source = origin.source.definedIn;
  if (!element || source === null) return null;
  return {
    type: "inner",
    path,
    key: outer.elementKey,
    relative: path.slice(outer.path.length + 1),
    element,
    component: componentOf(context, source),
  };
}
