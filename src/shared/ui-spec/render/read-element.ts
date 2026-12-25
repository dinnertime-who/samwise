import type { ComponentRenderProps } from "@json-render/react";
import type { CSSProperties } from "react";
import type { BaseElement } from "../index.ts";
import { elementStyle } from "./element-style.ts";
import type { PlacedProps } from "./render-spec.ts";

type Placed<T extends BaseElement["type"]> = Extract<
  BaseElement,
  { type: T }
>["props"] &
  PlacedProps;

/** json-render가 준 요소의 값과 CSS 선언 */
export function read<T extends BaseElement["type"]>(
  type: T,
  { element }: ComponentRenderProps,
): { props: Placed<T>; style: CSSProperties } {
  const props = element.props as unknown as Placed<T>;
  const source = { type, props, children: [] } as unknown as BaseElement;
  return { props, style: elementStyle(source, props.parentDirection) };
}
