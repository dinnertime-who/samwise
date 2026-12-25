import { isGenericFamily } from "../format/font-families.ts";
import {
  type BaseElement,
  isPainted,
  type PaintedElement,
  type Size,
} from "../index.ts";

/** 부모 컨테이너가 자식을 놓는 방법. null은 틀에 바로 놓인 맨 바깥 요소다. */
export type ParentDirection = "none" | "vertical" | "horizontal" | null;

export type ElementStyle = Record<string, string | number>;

type Dimension = "width" | "height";
type Axis = "main" | "cross";
type TextProps = Extract<BaseElement, { type: "Text" }>["props"];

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

/** 차례에서 빠져 x, y에 놓이는지 */
function isPlaced({ props }: BaseElement, parent: ParentDirection): boolean {
  return parent === "none" || (parent !== null && props.absolute);
}

function placedSize(size: Size, dimension: Dimension): ElementStyle {
  if (size.mode === "fixed") return { [dimension]: `${size.value}px` };
  if (size.mode === "fill") return { [dimension]: "100%" };
  return { [dimension]: dimension === "width" ? "max-content" : "fit-content" };
}

function placedStyle({ props }: BaseElement): ElementStyle {
  return {
    position: "absolute",
    left: `${props.x}px`,
    top: `${props.y}px`,
    ...placedSize(props.width, "width"),
    ...placedSize(props.height, "height"),
  };
}

function flowStyle({ props }: BaseElement, parent: ParentDirection) {
  const widthAxis = parent === "horizontal" ? "main" : "cross";
  return {
    ...sizeStyle(props.width, "width", widthAxis),
    ...heightStyle(props.height, parent),
  };
}

function baseStyle({ props }: BaseElement): ElementStyle {
  return {
    ...(props.rotation !== 0 && { rotate: `${props.rotation}deg` }),
    ...(props.opacity !== 1 && { opacity: props.opacity }),
  };
}

function paintStyle({ props }: PaintedElement): ElementStyle {
  const { background, border, shadow } = props;
  return {
    ...(background && { background }),
    ...(border && {
      border: `${border.width}px ${border.style} ${border.color}`,
    }),
    ...(shadow && {
      boxShadow: `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${shadow.color}`,
    }),
  };
}

function boxStyle(element: BaseElement): ElementStyle {
  if (!isPainted(element)) return {};
  const { props } = element;
  const padding = "padding" in props ? props.padding : null;
  return {
    ...(padding && {
      padding: `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`,
    }),
    ...paintStyle(element),
    ...("radius" in props && { borderRadius: `${props.radius}px` }),
  };
}

function fontStack(family: string): string {
  return isGenericFamily(family) ? family : `"${family}", sans-serif`;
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

type ContainerProps = Extract<BaseElement, { type: "Container" }>["props"];

function stackStyle({
  direction,
  gap,
  align,
  justify,
}: ContainerProps & { direction: "vertical" | "horizontal" }): ElementStyle {
  return {
    display: "flex",
    flexDirection: direction === "horizontal" ? "row" : "column",
    gap: `${gap}px`,
    alignItems: ALIGN[align],
    justifyContent: justify === "space-between" ? justify : ALIGN[justify],
  };
}

const CONTENT_STYLES: {
  [T in BaseElement["type"]]: (
    props: Extract<BaseElement, { type: T }>["props"],
  ) => ElementStyle;
} = {
  Container: (props) => ({
    ...(props.direction === "none"
      ? { display: "block" }
      : stackStyle({ ...props, direction: props.direction })),
    ...(props.clip && { overflow: "hidden" }),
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
  Rectangle: () => ({}),
  Ellipse: () => ({ borderRadius: "50%" }),
  Line: () => ({}),
  Icon: () => ({}),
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
  return {
    ...boxStyle(element),
    ...content(element.props),
    ...(isPlaced(element, parent)
      ? placedStyle(element)
      : flowStyle(element, parent)),
    ...inputHugStyle(element),
    ...baseStyle(element),
  };
}
