import type { ComponentRefElement, Spec } from "../format/elements.ts";
import type { ElementKey, Id } from "../format/primitives.ts";

export function componentRefs(
  spec: Spec,
): { key: ElementKey; element: ComponentRefElement }[] {
  return Object.entries(spec.elements).flatMap(([key, element]) =>
    element.type === "Component" ? [{ key, element }] : [],
  );
}

export function referencedIds(spec: Spec): Id[] {
  return componentRefs(spec).map(({ element }) => element.props.componentId);
}
