import {
  type AcceptsChildren,
  createId,
  type Editable,
  type ElementKey,
  type Id,
  type SpecElement,
  subtreeKeys,
} from "../../../shared/ui-spec/index.ts";
import type { Drop } from "./drop.ts";
import { setChildren } from "./patch.ts";

/** 복사한 요소들. 문서와 상관없이 다른 컴포넌트에도 붙인다. */
export type Clip = {
  roots: ElementKey[];
  elements: Record<ElementKey, SpecElement>;
  names: Record<ElementKey, string>;
};

export function copyElements(
  { spec, elementNames }: Editable,
  keys: readonly ElementKey[],
): Clip {
  const copied = keys.flatMap((key) => [...subtreeKeys(spec, key)]);
  const pick = <T>(record: Record<string, T>) =>
    Object.fromEntries(
      copied.flatMap((key) => {
        const value = record[key];
        return value === undefined ? [] : [[key, value] as const];
      }),
    );
  return {
    roots: [...keys],
    elements: pick(spec.elements),
    names: pick(elementNames),
  };
}

/** 복사한 요소가 담은 컴포넌트 */
export const componentsIn = ({ elements }: Clip): Id[] =>
  Object.values(elements).flatMap((element) =>
    element.type === "Component" ? [element.props.componentId] : [],
  );

/** 새 키를 붙여 넣는다. `shift`는 겹쳐 안 보이지 않게 옮기는 거리다. */
export function pasteElements<D extends Editable>(
  document: D,
  clip: Clip,
  {
    destination,
    accepts,
    shift,
  }: { destination: Drop; accepts: AcceptsChildren; shift: number },
): { document: D; keys: ElementKey[] } | null {
  const { spec, elementNames } = document;
  const parent = spec.elements[destination.parent];
  if (!parent || !accepts(parent)) return null;
  const ids = new Map(
    Object.keys(clip.elements).map((key) => [key, createId()] as const),
  );
  const idOf = (key: ElementKey) => ids.get(key) ?? key;
  const isRoot = new Set(clip.roots);
  const elements = Object.fromEntries(
    Object.entries(clip.elements).map(([key, element]) => {
      const by = isRoot.has(key) ? shift : 0;
      const { x, y } = element.props;
      return [
        idOf(key),
        {
          ...element,
          props: { ...element.props, x: x + by, y: y + by },
          children: (element.children as ElementKey[]).map(idOf),
        } as SpecElement,
      ];
    }),
  );
  const names = Object.fromEntries(
    Object.entries(clip.names).map(([key, name]) => [idOf(key), name]),
  );
  const keys = clip.roots.map(idOf);
  const children: ElementKey[] = parent.children;
  const added = {
    ...document,
    elementNames: { ...elementNames, ...names },
    spec: { ...spec, elements: { ...spec.elements, ...elements } },
  };
  return {
    keys,
    document: setChildren(added, destination.parent, [
      ...children.slice(0, destination.index),
      ...keys,
      ...children.slice(destination.index),
    ]),
  };
}
