import type {
  BaseElementType,
  ComponentRefElement,
  ElementOfType,
} from "../format/elements.ts";
import type { Id } from "../format/primitives.ts";

const noPadding = () => ({ top: 0, right: 0, bottom: 0, left: 0 });

function boxDefaults() {
  return {
    width: { mode: "hug" as const },
    height: { mode: "hug" as const },
    padding: noPadding(),
    background: null,
    border: null,
    radius: 0,
    shadow: null,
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
      align: "stretch",
      justify: "start",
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
};

export function createElement<T extends BaseElementType>(
  type: T,
): ElementOfType<T> {
  return factories[type]();
}

export function createComponentRef(componentId: Id): ComponentRefElement {
  return {
    type: "Component",
    props: { componentId, width: null, overrides: {} },
    children: [],
  };
}
