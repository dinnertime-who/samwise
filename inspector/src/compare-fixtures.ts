import type {
  DesignElement,
  Match,
  Measured,
  MeasuredText,
  Rgba,
} from "../../src/shared/inspection/index.ts";

export const BLUE: Rgba = { r: 37, g: 99, b: 235, a: 1 };
const none = { topLeft: [0, 0], topRight: [0, 0] } as const;

export function text(content: string, over: object = {}): MeasuredText {
  return {
    entered: false,
    content,
    isValue: null,
    box: { x: 10, y: 10, width: 40, height: 16 },
    truncated: false,
    fonts: ["Arial"],
    color: BLUE,
    fontSize: 14,
    fontWeight: 400,
    letterSpacing: 0,
    underline: false,
    ...over,
  } as MeasuredText;
}

export function measured(
  box: number[],
  over: Partial<Measured> = {},
): Measured {
  const [x = 0, y = 0, width = 100, height = 20] = box;
  const corner: [number, number] = [0, 0];
  return {
    box: { x, y, width, height },
    text: null,
    background: null,
    shownBackground: null,
    borders: { top: null, right: null, bottom: null, left: null },
    radius: {
      ...none,
      topLeft: corner,
      topRight: corner,
      bottomRight: corner,
      bottomLeft: corner,
    },
    shadows: [],
    opacity: 1,
    filters: [],
    transforms: [],
    pseudoElement: false,
    covered: false,
    ...over,
  };
}

const base = (path: string, children: string[] = []) => ({
  path,
  mark: null,
  children,
});

export const column = (
  path: string,
  children: string[],
  over: Partial<DesignElement> = {},
): DesignElement =>
  ({
    ...base(path, children),
    type: "Container",
    direction: "vertical",
    ...over,
  }) as DesignElement;

export const label = (
  path: string,
  over: Partial<DesignElement> = {},
): DesignElement =>
  ({ ...base(path), type: "Text", text: path, ...over }) as DesignElement;

export const found = (elements: DesignElement[]): Match[] =>
  elements.map(({ path }, target) => ({
    path,
    status: "found",
    by: "samwiseId",
    target,
  }));
