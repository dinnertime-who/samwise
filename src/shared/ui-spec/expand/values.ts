import type {
  BaseElement,
  BaseElementType,
  Override,
  OverrideField,
} from "../format/elements.ts";
import type { Size } from "../format/primitives.ts";

const OVERRIDABLE: Record<BaseElementType, readonly OverrideField[]> = {
  Container: [],
  Text: ["text"],
  Button: ["text"],
  Input: ["label", "placeholder", "inputType"],
};

/** 놓은 자리에서 바꿀 수 있는 값 */
export function overridableFields(
  type: BaseElementType,
): readonly OverrideField[] {
  return OVERRIDABLE[type];
}

export function applyValues(
  element: BaseElement,
  override: Override,
  width: Size | undefined,
): BaseElement {
  const changes = Object.fromEntries(
    overridableFields(element.type)
      .filter((field) => override[field] !== undefined)
      .map((field) => [field, override[field]]),
  );
  const props = { ...element.props, ...changes, ...(width && { width }) };
  return { ...element, props } as BaseElement;
}
