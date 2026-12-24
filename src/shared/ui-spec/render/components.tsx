import type {
  ComponentRegistry,
  ComponentRenderProps,
} from "@json-render/react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import type { BaseElement } from "../index.ts";
import { elementStyle } from "./element-style.ts";
import type { PlacedProps } from "./render-spec.ts";

type Placed<T extends BaseElement["type"]> = Extract<
  BaseElement,
  { type: T }
>["props"] &
  PlacedProps;

function read<T extends BaseElement["type"]>(
  type: T,
  { element }: ComponentRenderProps,
): { props: Placed<T>; style: CSSProperties } {
  const props = element.props as unknown as Placed<T>;
  const source = { type, props, children: [] } as unknown as BaseElement;
  return { props, style: elementStyle(source, props.parentDirection) };
}

/** 편집 중에는 눌러도 초점을 받지 않고 Tab 순서에도 들지 않는다. */
const unfocusable = {
  tabIndex: -1,
  onMouseDown: (event: MouseEvent) => event.preventDefault(),
};

function Container(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Container", renderProps);
  const fixed = (["width", "height"] as const).filter(
    (side) => props[side].mode === "fixed",
  );
  return (
    <div
      className="sw-container"
      data-path={props.path}
      data-fixed={fixed.join(" ")}
      style={style}
    >
      {renderProps.children}
      {props.notice !== null && (
        <div className="sw-notice" data-path={props.path}>
          {props.notice}
        </div>
      )}
    </div>
  );
}

function Text(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Text", renderProps);
  return (
    <div data-path={props.path} style={style}>
      {props.text}
    </div>
  );
}

function Button(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Button", renderProps);
  return (
    <button
      type="button"
      data-path={props.path}
      style={style}
      {...(!props.interactive && unfocusable)}
    >
      {props.text}
    </button>
  );
}

function Input(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Input", renderProps);
  return (
    <input
      type={props.inputType}
      aria-label={props.label}
      placeholder={props.placeholder}
      autoComplete="off"
      spellCheck={false}
      readOnly={!props.interactive || props.value !== undefined}
      {...(props.value !== undefined && { value: props.value })}
      data-path={props.path}
      style={style}
      {...(!props.interactive && unfocusable)}
    />
  );
}

export const registry: ComponentRegistry = { Container, Text, Button, Input };
