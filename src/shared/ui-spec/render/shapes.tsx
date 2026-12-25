import type {
  ComponentRegistry,
  ComponentRenderProps,
} from "@json-render/react";
import { createElement, type ReactNode } from "react";
import type { Size } from "../index.ts";
import { read } from "./read-element.ts";

/** 가는 선도 누를 수 있게 하는, 보이지 않는 선의 두께 */
const HIT = 12;

function Rectangle(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Rectangle", renderProps);
  return <div data-path={props.path} style={style} />;
}

function Ellipse(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Ellipse", renderProps);
  return <div data-path={props.path} style={style} />;
}

const isFlat = (size: Size) => size.mode === "fixed" && size.value === 0;

/** 상자의 대각선. 높이나 너비가 0이면 가로선이나 세로선이다. */
function Line(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Line", renderProps);
  const { color, thickness, flip } = props;
  const right = isFlat(props.width) ? "0" : "100%";
  const bottom = isFlat(props.height) ? "0" : "100%";
  const ends = {
    x1: "0",
    y1: flip ? bottom : "0",
    x2: right,
    y2: flip ? "0" : bottom,
  };
  return (
    <div data-path={props.path} style={style}>
      <svg className="sw-line" aria-hidden="true">
        <line
          {...ends}
          stroke={color}
          strokeWidth={thickness}
          strokeDasharray={
            props.style === "dashed"
              ? `${thickness * 3} ${thickness * 2}`
              : undefined
          }
        />
        <line
          {...ends}
          stroke="transparent"
          strokeWidth={Math.max(HIT, thickness)}
          pointerEvents="stroke"
        />
      </svg>
    </div>
  );
}

function Icon(renderProps: ComponentRenderProps): ReactNode {
  const { props, style } = read("Icon", renderProps);
  return (
    <div data-path={props.path} style={style}>
      <svg
        className="sw-icon"
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke={props.color}
        // 채운 조각은 currentColor를 쓴다.
        color={props.color}
        strokeWidth={props.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {props.nodes.map(([tag, attributes], index) =>
          createElement(tag, { key: `${index}:${tag}`, ...attributes }),
        )}
      </svg>
    </div>
  );
}

export const shapes: ComponentRegistry = { Rectangle, Ellipse, Line, Icon };
