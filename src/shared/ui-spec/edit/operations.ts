import { createId } from "../create/ids.ts";
import { isWithinPath } from "../element-path.ts";
import type {
  ElementOfType,
  ElementType,
  Spec,
  SpecElement,
} from "../format/elements.ts";
import type { ElementKey } from "../format/primitives.ts";
import { own } from "../record.ts";
import {
  type AcceptsChildren,
  type Editable,
  type EditFailure,
  type EditResult,
  isContainer,
} from "./result.ts";
import { findParent, subtreeKeys } from "./tree.ts";

interface Destination {
  parent: ElementKey;
  /** 옮기는 요소를 뺀 자식 목록에서의 자리 */
  index: number;
}

const failed = (reason: EditFailure) => ({ ok: false as const, reason });

function withChildren(
  spec: Spec,
  parent: ElementKey,
  change: (children: ElementKey[]) => ElementKey[],
): Spec {
  const element = spec.elements[parent];
  const children = change([...element.children]);
  return {
    ...spec,
    elements: {
      ...spec.elements,
      [parent]: { ...element, children } as SpecElement,
    },
  };
}

const childCount = (spec: Spec, key: ElementKey) =>
  own(spec.elements, key)?.children.length ?? 0;

const insertAt =
  ({ index }: Destination, key: ElementKey) =>
  (children: ElementKey[]) => [
    ...children.slice(0, index),
    key,
    ...children.slice(index),
  ];

/** 선택한 요소가 컨테이너면 그 안의 맨 끝, 아니면 바로 뒤. */
function placeAfter(
  spec: Spec,
  selected: ElementKey,
  acceptsChildren: AcceptsChildren,
): Destination | null {
  const element = own(spec.elements, selected);
  if (element && acceptsChildren(element)) {
    return { parent: selected, index: childCount(spec, selected) };
  }
  const found = findParent(spec, selected);
  return found && { parent: found.parent, index: found.index + 1 };
}

export function insertElement<D extends Editable>(
  document: D,
  {
    element,
    selected,
    acceptsChildren = isContainer,
    key = createId(),
  }: {
    element: SpecElement;
    selected?: ElementKey | null;
    acceptsChildren?: AcceptsChildren;
    key?: ElementKey;
  },
): { ok: true; document: D; key: ElementKey } | ReturnType<typeof failed> {
  const { spec } = document;
  const target = selected ?? spec.root;
  if (!own(spec.elements, target)) return failed("missingElement");
  const destination = placeAfter(spec, target, acceptsChildren);
  if (!destination) return failed("noContainer");
  const next = withChildren(
    spec,
    destination.parent,
    insertAt(destination, key),
  );
  next.elements[key] = element;
  return { ok: true, document: { ...document, spec: next }, key };
}

const omit = <T>(
  record: Record<string, T>,
  isDropped: (key: string) => boolean,
): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !isDropped(key)));

/** 안의 요소와 그 이름, 요소별 설정까지 지운다. */
export function removeElement<D extends Editable>(
  document: D,
  key: ElementKey,
): EditResult<D> {
  const { spec, elementNames, elementSettings } = document;
  if (key === spec.root) return failed("rootElement");
  const found = findParent(spec, key);
  if (!found) return failed("missingElement");
  const removed = subtreeKeys(spec, key);
  const next = withChildren(spec, found.parent, (children) =>
    children.filter((child) => child !== key),
  );
  const isRemovedPath = (path: string) =>
    [...removed].some((item) => isWithinPath(path, item));
  return {
    ok: true,
    document: {
      ...document,
      spec: { ...next, elements: omit(next.elements, (k) => removed.has(k)) },
      elementNames: omit(elementNames, (k) => removed.has(k)),
      ...(elementSettings && {
        elementSettings: omit(elementSettings, isRemovedPath),
      }),
    },
  };
}

/**
 * 요소를 다른 컨테이너나 다른 자리로 옮긴다. 경로에는 컨테이너가 없으므로
 * 요소를 가리키는 값은 그대로다.
 */
export function moveElement<D extends Editable>(
  document: D,
  key: ElementKey,
  {
    parent,
    index,
    acceptsChildren = isContainer,
  }: Destination & { acceptsChildren?: AcceptsChildren },
): EditResult<D> {
  const { spec } = document;
  if (key === spec.root) return failed("rootElement");
  const found = findParent(spec, key);
  const target = own(spec.elements, parent);
  if (!(found && target)) return failed("missingElement");
  if (!acceptsChildren(target)) return failed("noContainer");
  if (subtreeKeys(spec, key).has(parent)) return failed("intoItself");
  const without = withChildren(spec, found.parent, (children) =>
    children.filter((child) => child !== key),
  );
  const next = withChildren(without, parent, insertAt({ parent, index }, key));
  return { ok: true, document: { ...document, spec: next } };
}

export function moveElementStep<D extends Editable>(
  document: D,
  key: ElementKey,
  direction: "up" | "down",
): EditResult<D> {
  const found = findParent(document.spec, key);
  if (!found) return failed("missingElement");
  const index = found.index + (direction === "up" ? -1 : 1);
  if (index < 0 || index >= childCount(document.spec, found.parent)) {
    return failed("noSpace");
  }
  return moveElement(document, key, {
    parent: found.parent,
    index,
    acceptsChildren: () => true,
  });
}

/** 바깥 컨테이너로. 있던 컨테이너 바로 뒤에 놓는다. */
export function moveElementOut<D extends Editable>(
  document: D,
  key: ElementKey,
): EditResult<D> {
  const found = findParent(document.spec, key);
  if (!found) return failed("missingElement");
  const outer = findParent(document.spec, found.parent);
  if (!outer) return failed("noSpace");
  return moveElement(document, key, {
    parent: outer.parent,
    index: outer.index + 1,
    acceptsChildren: () => true,
  });
}

/** 바로 앞 컨테이너 안의 맨 끝으로. */
export function moveElementIn<D extends Editable>(
  document: D,
  key: ElementKey,
  acceptsChildren: AcceptsChildren = isContainer,
): EditResult<D> {
  const { spec } = document;
  const found = findParent(spec, key);
  if (!found) return failed("missingElement");
  const previous = spec.elements[found.parent].children[found.index - 1];
  if (previous === undefined) return failed("noSpace");
  return moveElement(document, key, {
    parent: previous,
    index: childCount(spec, previous),
    acceptsChildren,
  });
}

/** type이 다르면 바꾸지 않는다. */
export function updateProps<D extends Editable, T extends ElementType>(
  document: D,
  key: ElementKey,
  { type, props }: { type: T; props: Partial<ElementOfType<T>["props"]> },
): EditResult<D> {
  const { spec } = document;
  const element = own(spec.elements, key);
  if (element?.type !== type) return failed("missingElement");
  const next = { ...element, props: { ...element.props, ...props } };
  return {
    ok: true,
    document: {
      ...document,
      spec: {
        ...spec,
        elements: { ...spec.elements, [key]: next as SpecElement },
      },
    },
  };
}
