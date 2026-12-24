import type { BaseElement, Size } from "../index.ts";

/** 부모 컨테이너가 쌓는 방향. null은 틀에 바로 놓인 맨 바깥 요소다. */
export type ParentDirection = "vertical" | "horizontal" | null;

export type ElementStyle = Record<string, string | number>;

type Dimension = "width" | "height";
type Axis = "main" | "cross";
type TextProps = Extract<BaseElement, { type: "Text" }>["props"];

const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
]);

/**
 * 내용만큼의 높이는 줄어들지 않는다. 줄어들면 글자가 아래 요소와 겹친다.
 * 교차축 채우기는 크기가 auto여야 늘어나므로 크기를 적지 않는다.
 * 높이 채우기에 min-height: 0을 주면 내용이 길어도 페이지가 늘어나지 않고 아래 요소와 겹친다.
 */
const SIZE_STYLES: {
  [M in Size["mode"]]: (
    size: Extract<Size, { mode: M }>,
    dimension: Dimension,
    axis: Axis,
  ) => ElementStyle;
} = {
  hug: (_, dimension, axis) => {
    if (dimension === "height") {
      return {
        height: "fit-content",
        ...(axis === "main" && { flex: "0 0 auto" }),
      };
    }
    return {
      width: "fit-content",
      minWidth: 0,
      maxWidth: "100%",
      ...(axis === "main" && { flex: "0 1 auto" }),
    };
  },
  fill: (_, dimension, axis): ElementStyle => {
    if (axis === "cross") return { alignSelf: "stretch" };
    return { flex: "1 1 0", ...(dimension === "width" && { minWidth: 0 }) };
  },
  fixed: ({ value }, dimension, axis) => ({
    [dimension]: `${value}px`,
    ...(axis === "main" && { flex: "0 0 auto" }),
  }),
};

function sizeStyle(size: Size, dimension: Dimension, axis: Axis): ElementStyle {
  const style = SIZE_STYLES[size.mode] as (
    size: Size,
    dimension: Dimension,
    axis: Axis,
  ) => ElementStyle;
  return style(size, dimension, axis);
}

function heightStyle(height: Size, parent: ParentDirection): ElementStyle {
  // 맨 바깥 요소는 틀의 최소 높이를 채우고, 내용이 길면 늘어난다.
  if (parent === null && height.mode !== "fixed") return { flex: "1 0 auto" };
  const axis = parent === "horizontal" ? "cross" : "main";
  return sizeStyle(height, "height", axis);
}

function boxStyle({ props }: BaseElement): ElementStyle {
  const { padding, background, border, radius, shadow } = props;
  const { top, right, bottom, left } = padding;
  return {
    padding: `${top}px ${right}px ${bottom}px ${left}px`,
    ...(background && { background }),
    ...(border && {
      border: `${border.width}px ${border.style} ${border.color}`,
    }),
    borderRadius: `${radius}px`,
    ...(shadow && {
      boxShadow: `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${shadow.color}`,
    }),
  };
}

function fontStack(family: string): string {
  return GENERIC_FAMILIES.has(family) ? family : `"${family}", sans-serif`;
}

function textStyle(props: Omit<TextProps, "text">): ElementStyle {
  return {
    fontFamily: fontStack(props.fontFamily),
    fontSize: `${props.fontSize}px`,
    fontWeight: props.fontWeight,
    color: props.color,
    lineHeight: String(props.lineHeight),
    letterSpacing: `${props.letterSpacing}px`,
    textDecorationLine: props.underline ? "underline" : "none",
    textAlign: props.textAlign,
  };
}

const OVERFLOW_STYLES: Record<TextProps["overflow"], ElementStyle> = {
  wrap: { whiteSpace: "pre-line", overflowWrap: "anywhere" },
  ellipsis: {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  clip: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "clip" },
};

const ALIGN = { start: "flex-start", center: "center", end: "flex-end" };

const CONTENT_STYLES: {
  [T in BaseElement["type"]]: (
    props: Extract<BaseElement, { type: T }>["props"],
  ) => ElementStyle;
} = {
  Container: (props) => ({
    display: "flex",
    flexDirection: props.direction === "horizontal" ? "row" : "column",
    gap: `${props.gap}px`,
    alignItems: ALIGN[props.align],
    justifyContent:
      props.justify === "space-between" ? props.justify : ALIGN[props.justify],
  }),
  Text: (props) => ({
    ...textStyle(props),
    ...OVERFLOW_STYLES[props.overflow],
  }),
  Button: (props) => ({
    ...textStyle(props),
    ...OVERFLOW_STYLES[props.overflow],
  }),
  // 입력창은 언제나 한 줄이라 넘친 글자를 어떻게 자를지만 정한다.
  Input: (props) => ({
    ...textStyle(props),
    textOverflow: props.overflow === "ellipsis" ? "ellipsis" : "clip",
    "--sw-placeholder": props.placeholderColor,
  }),
};

/**
 * 입력창의 내용만큼 크기는 직접 정한다. 브라우저에 맡기면 WebKit은 줄 높이를 높이에 넣지 않고,
 * 기본 너비도 엔진마다 다르다. 너비는 글자 20자 자리다.
 */
function inputHugStyle(element: BaseElement): ElementStyle {
  if (element.type !== "Input") return {};
  const { width, height, padding, border, fontSize, lineHeight } =
    element.props;
  const borders = 2 * (border?.width ?? 0);
  const inline = padding.left + padding.right + borders;
  const block = padding.top + padding.bottom + borders;
  return {
    ...(width.mode === "hug" && { width: `calc(20ch + ${inline}px)` }),
    ...(height.mode === "hug" && {
      height: `${fontSize * lineHeight + block}px`,
    }),
  };
}

/** 요소의 값을 CSS 선언으로 바꾼다. */
export function elementStyle(
  element: BaseElement,
  parent: ParentDirection,
): ElementStyle {
  const content = CONTENT_STYLES[element.type] as unknown as (
    props: BaseElement["props"],
  ) => ElementStyle;
  const widthAxis = parent === "horizontal" ? "main" : "cross";
  const width = sizeStyle(element.props.width, "width", widthAxis);
  const height = heightStyle(element.props.height, parent);
  return {
    ...boxStyle(element),
    ...content(element.props),
    ...width,
    ...height,
    ...inputHugStyle(element),
  };
}
