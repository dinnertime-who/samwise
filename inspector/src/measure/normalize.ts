/* 같은 모양을 같은 값으로 바꾼다. */
import type {
  BorderSide,
  Box,
  Corners,
  Measured,
  MeasuredText,
  Radius,
  Rgba,
  Shadow,
} from "../../../src/shared/inspection/index.ts";
import type { Drawn } from "./cdp.ts";
import type { RawBox, RawElement, RawLooks, RawText } from "./raw.ts";

const round = (value: number, digits = 2) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

/** `color(srgb r g b / a)`를 8비트 값으로 바꾼다. 완전히 투명하면 null이다. */
export function toRgba(color: string): Rgba | null {
  const found = color.match(/^color\(srgb ([^)]+)\)$/);
  if (!found?.[1]) return null;
  const [r = 0, g = 0, b = 0, a = 1] = found[1]
    .split(/[\s/]+/)
    .map((value) => (value === "none" ? 0 : Number(value)));
  if (a <= 0) return null;
  const byte = (channel: number) =>
    Math.round(Math.min(1, Math.max(0, channel)) * 255);
  return { r: byte(r), g: byte(g), b: byte(b), a: round(Math.min(1, a)) };
}

/** 자신부터 바깥쪽 순서로 겹친 색을 합친다. 맨 뒤는 브라우저의 흰 바탕이다. */
export function blend(layers: string[]): Rgba {
  let shown = { r: 255, g: 255, b: 255 };
  for (const layer of layers.toReversed()) {
    const top = toRgba(layer);
    if (!top) continue;
    const over = (front: number, back: number) =>
      Math.round(front * top.a + back * (1 - top.a));
    shown = {
      r: over(top.r, shown.r),
      g: over(top.g, shown.g),
      b: over(top.b, shown.b),
    };
  }
  return { ...shown, a: 1 };
}

/** 둥글기 하나를 가로, 세로 px로 바꾼다. 비율은 요소의 크기에 대한 것이다. */
function radiusPair(value: string, { width, height }: Box): Radius {
  const [first = "0", second = first] = value.split(" ");
  const length = (part: string, size: number) => {
    const number = Number.parseFloat(part) || 0;
    return part.endsWith("%") ? (number / 100) * size : number;
  };
  return [length(first, width), length(second, height)];
}

/**
 * 실제로 그려지는 둥글기. 이웃한 두 모서리의 합이 변보다 길면 브라우저는 모든 모서리를
 * 같은 비율로 줄인다.
 */
export function toCorners(values: string[], box: Box): Corners {
  const pairs = [0, 1, 2, 3].map((i) => radiusPair(values[i] ?? "0", box));
  const [topLeft, topRight, bottomRight, bottomLeft] = pairs as [
    Radius,
    Radius,
    Radius,
    Radius,
  ];
  const ratio = (size: number, sum: number) => (sum > size ? size / sum : 1);
  const scale = Math.min(
    ratio(box.width, topLeft[0] + topRight[0]),
    ratio(box.width, bottomLeft[0] + bottomRight[0]),
    ratio(box.height, topLeft[1] + bottomLeft[1]),
    ratio(box.height, topRight[1] + bottomRight[1]),
  );
  const shrink = ([x, y]: Radius): Radius =>
    x === 0 || y === 0 ? [0, 0] : [round(x * scale), round(y * scale)];
  return {
    topLeft: shrink(topLeft),
    topRight: shrink(topRight),
    bottomRight: shrink(bottomRight),
    bottomLeft: shrink(bottomLeft),
  };
}

/** 두께가 0이거나 선이 없거나 완전히 투명한 테두리는 없는 것이다. */
export function toBorder({
  width,
  style,
  color,
}: RawLooks["borders"][number]): BorderSide | null {
  const size = Number.parseFloat(width) || 0;
  const rgba = toRgba(color);
  if (size === 0 || style === "none" || style === "hidden" || !rgba) {
    return null;
  }
  return { width: round(size), color: rgba };
}

/** 투명하거나 상자 뒤에 완전히 숨는 그림자는 없는 것이다. */
export function toShadows(shadows: RawLooks["shadows"]): Shadow[] {
  return shadows.flatMap(({ color, lengths, inset }) => {
    const rgba = toRgba(color);
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    const hidden = [x, y, blur, spread].every((length) => length === 0);
    if (!rgba || hidden) return [];
    return [{ color: rgba, x, y, blur, spread, inset }];
  });
}

/** 옮기기만 하는 행렬인지. 옮긴 것은 위치에 드러난다. */
function onlyMoves(matrix: string): boolean {
  const found = matrix.match(/^matrix(3d)?\(([^)]+)\)$/);
  if (!found?.[2]) return false;
  const values = found[2].split(",").map(Number);
  const [size, moved] = found[1] ? [16, [12, 13, 14]] : [6, [4, 5]];
  const columns = found[1] ? 4 : 2;
  return (
    values.length === size &&
    values.every(
      (value, index) =>
        (moved as number[]).includes(index) ||
        value === (index % (columns + 1) === 0 ? 1 : 0),
    )
  );
}

/** 위치만 바꾸거나 아무것도 바꾸지 않는 변형은 없는 것이다. */
export function toTransforms(values: string[]): string[] {
  return values.filter((value) => {
    const [name, ...rest] = value.split(" ");
    if (name === "translate") return false;
    if (name === "matrix") return !onlyMoves(rest.join(" "));
    return value !== "scale 1" && value !== "rotate 0deg";
  });
}

const toBox = ({ x, y, width, height }: RawBox): Box => ({
  x: round(x),
  y: round(y),
  width: round(width),
  height: round(height),
});

interface Screen {
  drawn: Drawn[];
  scroll: { x: number; y: number };
}

function toText(
  text: RawText,
  probes: number[],
  { drawn, scroll }: Screen,
): MeasuredText {
  const style = {
    color: toRgba(text.color),
    fontSize: round(Number.parseFloat(text.fontSize)),
    fontWeight: Number(text.fontWeight),
    letterSpacing: round(Number.parseFloat(text.letterSpacing) || 0),
    underline: text.underline,
  };
  if (text.source === "secret") return { ...style, entered: true };
  const own = probes.flatMap((probe) => drawn[probe] ?? []);
  const fonts = [...new Set(own.flatMap((one) => one.fonts))].sort();
  if (text.source === "dom") {
    const { content, box, truncated } = text;
    return {
      ...style,
      entered: false,
      content,
      isValue: null,
      box: box && toBox(box),
      truncated,
      fonts,
    };
  }
  const { content, isValue, contentBox } = text;
  const quad = own[0]?.box;
  const box = quad && { ...quad, x: quad.x + scroll.x, y: quad.y + scroll.y };
  return {
    ...style,
    entered: false,
    content,
    isValue,
    box: box ? toBox(box) : null,
    truncated: !!box && box.width > contentBox.width + 0.5,
    fonts,
  };
}

export function toMeasured(raw: RawElement, screen: Screen): Measured {
  const box = toBox(raw.box);
  const [top, right, bottom, left] = raw.borders.map(toBorder);
  const borders = {
    top: top ?? null,
    right: right ?? null,
    bottom: bottom ?? null,
    left: left ?? null,
  };
  const background = toRgba(raw.background);
  const shadows = toShadows(raw.shadows);
  // 배경, 테두리, 그림자가 모두 없으면 둥근 모서리는 보이지 않는다.
  const painted =
    !!background || shadows.length > 0 || Object.values(borders).some(Boolean);
  return {
    box,
    text: raw.text && toText(raw.text, raw.probes, screen),
    background,
    shownBackground: raw.layers && blend(raw.layers),
    borders,
    radius: toCorners(painted ? raw.radius : [], box),
    shadows,
    opacity: round(raw.opacity, 3),
    filters: raw.filters,
    transforms: toTransforms(raw.transforms),
    pseudoElement: raw.pseudoElement,
    covered: raw.covered,
  };
}
