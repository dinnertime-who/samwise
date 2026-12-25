import type {
  BaseElementType,
  ComponentRefElement,
  ElementOfType,
} from "../format/elements.ts";
import type { Id } from "../format/primitives.ts";

const noPadding = () => ({ top: 0, right: 0, bottom: 0, left: 0 });

const position = () => ({ x: 0, y: 0, absolute: false });

function baseDefaults() {
  return {
    width: { mode: "hug" as const },
    height: { mode: "hug" as const },
    ...position(),
    rotation: 0,
    opacity: 1,
  };
}

const noPaint = () => ({ background: null, border: null, shadow: null });

function boxDefaults() {
  return {
    ...baseDefaults(),
    padding: noPadding(),
    ...noPaint(),
    radius: 0,
  };
}

/** 내용이 없어 크기를 스스로 정하지 못하는 도형 */
function shapeDefaults(width: number, height: number) {
  return {
    ...baseDefaults(),
    width: { mode: "fixed" as const, value: width },
    height: { mode: "fixed" as const, value: height },
  };
}

function textDefaults() {
  return {
    fontFamily: "sans-serif",
    fontSize: 14,
    fontWeight: 400,
    color: "#111111",
    lineHeight: 1.5,
    letterSpacing: 0,
    underline: false,
    textAlign: "left" as const,
    overflow: "wrap" as const,
  };
}

const factories: {
  [T in BaseElementType]: () => ElementOfType<T>;
} = {
  Container: () => ({
    type: "Container",
    props: {
      ...boxDefaults(),
      width: { mode: "fill" },
      direction: "vertical",
      gap: 8,
      align: "start",
      justify: "start",
      clip: false,
    },
    children: [],
  }),
  Text: () => ({
    type: "Text",
    props: { ...boxDefaults(), ...textDefaults(), text: "텍스트" },
    children: [],
  }),
  Button: () => ({
    type: "Button",
    props: {
      ...boxDefaults(),
      padding: { top: 8, right: 16, bottom: 8, left: 16 },
      background: "#2563eb",
      radius: 6,
      ...textDefaults(),
      color: "#ffffff",
      textAlign: "center",
      text: "버튼",
    },
    children: [],
  }),
  Input: () => ({
    type: "Input",
    props: {
      ...boxDefaults(),
      width: { mode: "fill" },
      padding: { top: 8, right: 12, bottom: 8, left: 12 },
      border: { width: 1, color: "#d4d4d8", style: "solid" },
      radius: 6,
      ...textDefaults(),
      label: "라벨",
      placeholder: "",
      placeholderColor: "#a1a1aa",
      inputType: "text",
    },
    children: [],
  }),
  Rectangle: () => ({
    type: "Rectangle",
    props: {
      ...shapeDefaults(100, 100),
      ...noPaint(),
      background: "#d9d9de",
      radius: 0,
    },
    children: [],
  }),
  Ellipse: () => ({
    type: "Ellipse",
    props: {
      ...shapeDefaults(100, 100),
      ...noPaint(),
      background: "#d9d9de",
    },
    children: [],
  }),
  Line: () => ({
    type: "Line",
    props: {
      ...shapeDefaults(100, 0),
      color: "#111111",
      thickness: 1,
      style: "solid",
      flip: false,
    },
    children: [],
  }),
  Icon: () => ({
    type: "Icon",
    props: {
      ...shapeDefaults(24, 24),
      name: "circle",
      nodes: [["circle", { cx: "12", cy: "12", r: "10" }]],
      color: "#111111",
      strokeWidth: 2,
    },
    children: [],
  }),
};

export function createElement<T extends BaseElementType>(
  type: T,
): ElementOfType<T> {
  return factories[type]();
}

/** 새 컴포넌트를 그리기 시작하는 흰 프레임. 안의 것은 자유롭게 놓는다. */
export function createArtboard(): ElementOfType<"Container"> {
  const element = createElement("Container");
  Object.assign(element.props, {
    direction: "none",
    background: "#ffffff",
    width: { mode: "fixed", value: 360 },
    height: { mode: "fixed", value: 240 },
  });
  return element;
}

export function createComponentRef(componentId: Id): ComponentRefElement {
  return {
    type: "Component",
    props: {
      componentId,
      width: null,
      height: null,
      ...position(),
      overrides: {},
    },
    children: [],
  };
}
