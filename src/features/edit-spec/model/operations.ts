import {
  type AcceptsChildren,
  type BaseElement,
  createComponentRef,
  createElement,
  type Editable,
  type EditResult,
  type ElementKey,
  type ElementPath,
  findParent,
  type Id,
  insertElement,
  moveElement,
  moveElementIn,
  moveElementOut,
  moveElementStep,
  type Override,
  type OverrideField,
  removeElement,
  type Size,
  type SpecElement,
  takesChildren,
  updateProps,
} from "../../../shared/ui-spec/index.ts";
import { drawElement } from "./draw.ts";
import { componentOf, targetAt } from "./target.ts";
import type { Change, SpecContext, Target } from "./types.ts";

/** 컨테이너와, 원본이 컨테이너 하나인 놓은 컴포넌트가 자식을 받는다. */
export function acceptsChildren(context: SpecContext): AcceptsChildren {
  return (element) => {
    if (element.type === "Container") return true;
    if (element.type !== "Component") return false;
    const component = componentOf(context, element.props.componentId);
    return component !== null && takesChildren(component.document.spec);
  };
}

/** 자식을 저마다의 자리에 놓는 요소인지. 놓은 컴포넌트는 원본의 맨 바깥을 따른다. */
export function isFree(context: SpecContext, key: ElementKey): boolean {
  let element: SpecElement | undefined = context.document.spec.elements[key];
  if (element?.type === "Component") {
    const spec = componentOf(context, element.props.componentId)?.document.spec;
    element = spec?.elements[spec.root];
  }
  return element?.type === "Container" && element.props.direction === "none";
}

/** 맨 바깥이 자식을 받아야 요소를 더할 수 있다. */
export function canAdd(context: SpecContext): boolean {
  const { spec } = context.document;
  const root = spec.elements[spec.root];
  return root !== undefined && acceptsChildren(context)(root);
}

/** 문서의 요소를 다루는 일은 직접 가진 요소와 놓은 자리에만 한다. 맨 바깥은 옮기거나 지우지 못한다. */
export function movableKey(
  { document }: SpecContext,
  target: Target | null,
): ElementKey | null {
  if (!target || target.type === "inner") return null;
  return target.key === document.spec.root ? null : target.key;
}

export type NewElement =
  | { type: Exclude<BaseElement["type"], "Icon"> }
  | { type: "Component"; componentId: Id };

/** 자유 배치 프레임에 목록으로 더한 요소를 두는 자리 */
const ADDED_AT = { x: 24, y: 24 };

/** 선택한 요소 바로 뒤에, 자식을 받는 요소면 그 안의 맨 끝에 더한다. */
export function addElement<D extends Editable>(
  context: SpecContext & { document: D },
  selected: ElementPath | null,
  added: NewElement,
): Change<D> | null {
  const element: SpecElement =
    added.type === "Component"
      ? createComponentRef(added.componentId)
      : createElement(added.type);
  const result = insertElement(context.document, {
    element,
    selected: targetAt(context, selected)?.key ?? null,
    acceptsChildren: acceptsChildren(context),
  });
  if (!result.ok) return null;
  const { document, key } = result;
  const parent = findParent(document.spec, key)?.parent;
  const placed =
    parent && isFree(context, parent)
      ? withElement(
          document,
          key,
          drawElement(added, { at: ADDED_AT, size: null }),
        )
      : document;
  return { document: placed, select: key };
}

/** 지운 뒤에는 다음 형제, 없으면 앞 형제, 없으면 부모를 선택한다. */
export function deleteElement<D extends Editable>(
  document: D,
  key: ElementKey,
): Change<D> | null {
  const found = findParent(document.spec, key);
  const result = removeElement(document, key);
  if (!(found && result.ok)) return null;
  const siblings = result.document.spec.elements[found.parent]?.children ?? [];
  const select =
    siblings[found.index] ?? siblings[found.index - 1] ?? found.parent;
  return { document: result.document, select };
}

export type MoveDirection = "up" | "down" | "out" | "in";

const MOVES: Record<
  MoveDirection,
  <D extends Editable>(
    document: D,
    key: ElementKey,
    accepts: AcceptsChildren,
  ) => EditResult<D>
> = {
  up: (document, key) => moveElementStep(document, key, "up"),
  down: (document, key) => moveElementStep(document, key, "down"),
  out: (document, key) => moveElementOut(document, key),
  in: moveElementIn,
};

export function moveByKey<D extends Editable>(
  context: SpecContext & { document: D },
  key: ElementKey,
  direction: MoveDirection,
): Change<D> | null {
  const accepts = acceptsChildren(context);
  const result = MOVES[direction](context.document, key, accepts);
  return result.ok ? { document: result.document, select: key } : null;
}

export function moveTo<D extends Editable>(
  context: SpecContext & { document: D },
  key: ElementKey,
  destination: { parent: ElementKey; index: number },
): Change<D> | null {
  const result = moveElement(context.document, key, {
    ...destination,
    acceptsChildren: acceptsChildren(context),
  });
  return result.ok ? { document: result.document, select: key } : null;
}

function withElement<D extends Editable>(
  document: D,
  key: ElementKey,
  element: SpecElement,
): D {
  const elements = { ...document.spec.elements, [key]: element };
  return { ...document, spec: { ...document.spec, elements } };
}

/** 직접 가진 기본 요소의 값 */
export function setProps<D extends Editable>(
  document: D,
  key: ElementKey,
  props: Partial<BaseElement["props"]> | Record<string, unknown>,
): D {
  const element = document.spec.elements[key];
  if (!element || element.type === "Component") return document;
  const result = updateProps(document, key, {
    type: element.type,
    props: props as never,
  });
  return result.ok ? result.document : document;
}

/**
 * 놓은 컴포넌트에서 바꾼 값. `relative`는 놓은 자리에서 안쪽으로 이은 경로이고 자리 자체는
 * 빈 글자다. `value`가 undefined면 원본 값으로 돌린다.
 */
export function setOverride<D extends Editable, F extends OverrideField>(
  document: D,
  {
    key,
    relative,
    field,
    value,
  }: {
    key: ElementKey;
    relative: ElementPath;
    field: F;
    value: Override[F] | undefined;
  },
): D {
  const element = document.spec.elements[key];
  if (element?.type !== "Component") return document;
  const { [relative]: current, ...others } = element.props.overrides;
  const { [field]: _, ...kept } = current ?? {};
  const next: Override =
    value === undefined ? kept : { ...kept, [field]: value };
  const overrides =
    Object.keys(next).length > 0 ? { ...others, [relative]: next } : others;
  return withElement(document, key, {
    ...element,
    props: { ...element.props, overrides },
  });
}

/** 없어진 안쪽 요소에 남은 값을 지운다. */
export function removeOverride<D extends Editable>(
  document: D,
  key: ElementKey,
  relative: ElementPath,
): D {
  const element = document.spec.elements[key];
  if (element?.type !== "Component") return document;
  const { [relative]: _, ...overrides } = element.props.overrides;
  return withElement(document, key, {
    ...element,
    props: { ...element.props, overrides },
  });
}

/** 놓은 컴포넌트의 크기. null은 원본 값이다. */
export function setPlacementSize<D extends Editable>(
  document: D,
  key: ElementKey,
  size: { width?: Size | null; height?: Size | null },
): D {
  const element = document.spec.elements[key];
  if (element?.type !== "Component") return document;
  return withElement(document, key, {
    ...element,
    props: { ...element.props, ...size },
  });
}

export function renameElement<D extends Editable>(
  document: D,
  key: ElementKey,
  name: string,
): D {
  const { [key]: _, ...others } = document.elementNames;
  const elementNames = name.trim() ? { ...others, [key]: name } : others;
  return { ...document, elementNames };
}
