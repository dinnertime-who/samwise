import type {
  BaseElement,
  BaseElementType,
  ComponentRefElement,
  Override,
  OverrideField,
} from "../format/elements.ts";

const OVERRIDABLE: Record<BaseElementType, readonly OverrideField[]> = {
  Container: [],
  Rectangle: [],
  Ellipse: [],
  Line: [],
  Icon: [],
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

/** 놓은 자리가 원본의 맨 바깥 요소 대신 정하는 자리와 크기 */
export type PlacedValues = Pick<
  BaseElement["props"],
  "x" | "y" | "absolute"
> & {
  width: BaseElement["props"]["width"] | null;
  height: BaseElement["props"]["height"] | null;
};

/** 놓은 자리의 값에 바깥에서 먼저 정한 값을 덮는다. 바깥이 정하지 않은 크기만 남는다. */
export function placedValues(
  { width, height, x, y, absolute }: ComponentRefElement["props"],
  outer: PlacedValues | undefined,
): PlacedValues {
  if (!outer) return { width, height, x, y, absolute };
  return {
    ...outer,
    width: outer.width ?? width,
    height: outer.height ?? height,
  };
}

export function applyValues(
  element: BaseElement,
  override: Override,
  placed: PlacedValues | undefined,
): BaseElement {
  const changes = Object.fromEntries(
    overridableFields(element.type)
      .filter((field) => override[field] !== undefined)
      .map((field) => [field, override[field]]),
  );
  const { width, height, ...position } = placed ?? {};
  const props = {
    ...element.props,
    ...changes,
    ...position,
    ...(width && { width }),
    ...(height && { height }),
  };
  return { ...element, props } as BaseElement;
}
