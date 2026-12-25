import { createElement } from "../create/elements.ts";
import { isWithinPath, joinPath } from "../element-path.ts";
import type {
  ComponentRefElement,
  Override,
  OverrideField,
  Spec,
} from "../format/elements.ts";
import type { ElementKey, ElementPath, Id } from "../format/primitives.ts";
import { resolveComponent } from "../library/resolve.ts";
import type {
  ComponentLibrary,
  LibraryComponent,
  Owner,
} from "../library/workspace.ts";
import { own } from "../record.ts";
import type {
  ExpandHost,
  Expansion,
  PlacementStep,
  StaleValue,
  UnresolvedReason,
} from "./types.ts";
import { applyValues, type PlacedValues, placedValues } from "./values.ts";

/**
 * 펼친 요소가 이보다 많으면 더 들어가지 않는다. 서로를 여러 번 담는 파일은 요소가 기하급수로
 * 늘어 열기만 해도 앱이 멈춘다.
 */
const MAX_ELEMENTS = 5000;

/** 지금 펼치고 있는 문서 하나 */
interface Frame {
  spec: Spec;
  elementNames: Record<ElementKey, string>;
  definedIn: Id | null;
  owner: Owner;
  /** 놓은 자리의 경로. 펼칠 문서 자체면 빈 글자 */
  prefix: ElementPath;
  placements: PlacementStep[];
  /** 순환을 찾기 위한, 지금 안쪽까지 들어온 컴포넌트 */
  stack: ReadonlySet<string>;
}

interface Context {
  library: ComponentLibrary;
  projectId: Owner;
  result: Expansion;
  /** 먼저 적은 바깥 문서의 값이 이긴다 */
  overrides: Map<ElementPath, Override>;
  placed: Map<ElementPath, PlacedValues>;
  names: Map<ElementPath, string>;
  written: { path: ElementPath; placement: ElementPath; values: Override }[];
  count: number;
}

interface Place {
  frame: Frame;
  key: ElementKey;
  path: ElementPath;
}

const componentKey = (owner: Owner, id: Id) => `${owner ?? ""}:${id}`;

function pathOf(frame: Frame, key: ElementKey): ElementPath {
  const isInstanceRoot = frame.prefix !== "" && key === frame.spec.root;
  return isInstanceRoot ? frame.prefix : joinPath(frame.prefix, key);
}

function setOrigin(context: Context, { frame, key, path }: Place): void {
  const name = context.names.get(path);
  context.result.origins[path] = {
    source: { definedIn: frame.definedIn, elementKey: key },
    placements: frame.placements,
    ...(name !== undefined && { name }),
  };
}

function walk(context: Context, frame: Frame, key: ElementKey): ElementPath {
  const element = own(frame.spec.elements, key);
  const path = pathOf(frame, key);
  if (!element) return path;
  context.count += 1;
  const name = own(frame.elementNames, key);
  if (name !== undefined && !context.names.has(path)) {
    context.names.set(path, name);
  }
  if (element.type === "Component") {
    expandRef(context, { frame, key, path }, element);
    return path;
  }
  const applied = applyValues(
    element,
    context.overrides.get(path) ?? {},
    context.placed.get(path),
  );
  if (applied.type === "Container") {
    const children = applied.children.map((child) =>
      walk(context, frame, child),
    );
    context.result.spec.elements[path] = { ...applied, children };
  } else {
    context.result.spec.elements[path] = applied;
  }
  setOrigin(context, { frame, key, path });
  return path;
}

function collectValues(
  context: Context,
  path: ElementPath,
  { props }: ComponentRefElement,
): void {
  context.placed.set(path, placedValues(props, context.placed.get(path)));
  for (const [relative, values] of Object.entries(props.overrides)) {
    const target = joinPath(path, relative);
    context.overrides.set(target, {
      ...values,
      ...context.overrides.get(target),
    });
    context.written.push({ path: target, placement: path, values });
  }
}

function drawPlaceholder(
  context: Context,
  place: Place,
  problem: UnresolvedReason & { componentId: Id },
): void {
  const box = createElement("Container");
  box.props.width = { mode: "hug" };
  context.result.spec.elements[place.path] = applyValues(
    box,
    {},
    context.placed.get(place.path),
  );
  context.result.unresolved.push({ ...problem, path: place.path });
  setOrigin(context, place);
}

function enter(
  { frame, key, path }: Place,
  { owner, document }: LibraryComponent,
): Frame {
  return {
    spec: document.spec,
    elementNames: document.elementNames,
    definedIn: document.id,
    owner,
    prefix: path,
    placements: [
      ...frame.placements,
      {
        definedIn: frame.definedIn,
        elementKey: key,
        path,
        componentId: document.id,
        componentName: document.name,
      },
    ],
    stack: new Set(frame.stack).add(componentKey(owner, document.id)),
  };
}

/** 자식은 원본이 컨테이너 하나일 때만 받는다. */
export function takesChildren(spec: Spec): boolean {
  return (
    Object.keys(spec.elements).length === 1 &&
    own(spec.elements, spec.root)?.type === "Container"
  );
}

function insertChildren(
  context: Context,
  { frame, path }: Place,
  { element, source }: { element: ComponentRefElement; source: Spec },
): void {
  if (element.children.length === 0) return;
  const target = context.result.spec.elements[path];
  if (!takesChildren(source) || target?.type !== "Container") {
    context.result.unresolved.push({
      reason: "strayChildren",
      childKeys: [...element.children],
      componentId: element.props.componentId,
      path,
    });
    return;
  }
  const children = element.children.map((child) => walk(context, frame, child));
  context.result.spec.elements[path] = { ...target, children };
}

function expandRef(
  context: Context,
  place: Place,
  element: ComponentRefElement,
): void {
  const { componentId } = element.props;
  collectValues(context, place.path, element);
  const found = resolveComponent(context.library, componentId, {
    from: place.frame.owner,
    projectId: context.projectId,
  });
  if (!found.ok) {
    const { ok: _, ...failure } = found;
    drawPlaceholder(context, place, { ...failure, componentId });
    return;
  }
  const { owner, document } = found.component;
  if (place.frame.stack.has(componentKey(owner, componentId))) {
    drawPlaceholder(context, place, { reason: "cycle", componentId });
    return;
  }
  if (context.count > MAX_ELEMENTS) {
    drawPlaceholder(context, place, { reason: "tooLarge", componentId });
    return;
  }
  walk(context, enter(place, found.component), document.spec.root);
  insertChildren(context, place, { element, source: document.spec });
}

function findStale(context: Context, host: ExpandHost): StaleValue[] {
  const { spec, unresolved } = context.result;
  const isGone = (path: ElementPath) =>
    !own(spec.elements, path) &&
    !unresolved.some(
      (place) =>
        place.reason !== "strayChildren" && isWithinPath(path, place.path),
    );
  const overrides = context.written
    .filter(({ path }) => isGone(path))
    .map(({ path, placement, values }) => ({
      type: "override" as const,
      path,
      placement,
      fields: Object.keys(values) as OverrideField[],
    }));
  const settings = Object.keys(host.elementSettings ?? {})
    .filter(isGone)
    .map((path) => ({ type: "elementSetting" as const, path }));
  return [...overrides, ...settings];
}

/**
 * 컴포넌트 참조를 모두 펼친 일반 스펙을 만든다. 펼친 요소의 키는 ElementPath다.
 * 그리지 못한 자리는 빈 컨테이너로 채우고 unresolved에 적는다.
 */
export function expandSpec(
  library: ComponentLibrary,
  host: ExpandHost,
): Expansion {
  const context: Context = {
    library,
    projectId: host.projectId,
    result: {
      spec: { root: host.spec.root, elements: {} },
      origins: {},
      unresolved: [],
      stale: [],
    },
    overrides: new Map(),
    placed: new Map(),
    names: new Map(),
    written: [],
    count: 0,
  };
  const { componentId = null } = host;
  const stack = componentId ? [componentKey(host.owner, componentId)] : [];
  const frame: Frame = {
    spec: host.spec,
    elementNames: host.elementNames,
    definedIn: componentId,
    owner: host.owner,
    prefix: "",
    placements: [],
    stack: new Set(stack),
  };
  walk(context, frame, host.spec.root);
  context.result.stale = findStale(context, host);
  return context.result;
}
