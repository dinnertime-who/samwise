/* 비교한 값의 이름과, 그 값을 적는 글 */
import type {
  BorderSide,
  Borders,
  ComparedProperty,
  ComparedValues,
  Corners,
  Radius,
  Rgba,
  Shadow,
} from "../../../shared/inspection";

/** 값 한 줄. `swatch`가 있으면 글 앞에 그 색을 칠한다. */
export interface ValueLine {
  text: string;
  swatch?: Rgba;
}

interface PropertyText<V> {
  label: string;
  lines(value: V): ValueLine[];
}

const rounded = (value: number) => Math.round(value * 100) / 100;

const one = (text: string): ValueLine[] => [{ text }];
const px = (value: number) => one(`${rounded(value)}px`);
const presence = (value: boolean) => one(value ? "있음" : "없음");
const list = (values: string[]) =>
  values.length === 0 ? one("없음") : values.map((text) => ({ text }));

const hexByte = (value: number) =>
  Math.round(value).toString(16).padStart(2, "0").toUpperCase();

function colorLine(color: Rgba, before = ""): ValueLine {
  const hex = `#${hexByte(color.r)}${hexByte(color.g)}${hexByte(color.b)}`;
  const alpha = color.a < 1 ? ` ${rounded(color.a * 100)}%` : "";
  return { text: `${before}${hex}${alpha}`, swatch: color };
}

const color = (value: Rgba | null) =>
  value ? [colorLine(value)] : one("없음");

const SIDES = [
  ["top", "위"],
  ["right", "오른쪽"],
  ["bottom", "아래"],
  ["left", "왼쪽"],
] as const;

function sideLine(side: BorderSide | null, name: string): ValueLine {
  const before = name ? `${name} ` : "";
  if (!side) return { text: `${before}없음` };
  return colorLine(side.color, `${before}${rounded(side.width)}px `);
}

const same = (values: unknown[]) =>
  new Set(values.map((value) => JSON.stringify(value))).size === 1;

function borders(value: Borders): ValueLine[] {
  if (same(SIDES.map(([side]) => value[side]))) {
    return [sideLine(value.top, "")];
  }
  return SIDES.map(([side, name]) => sideLine(value[side], name));
}

const CORNERS = [
  ["topLeft", "왼쪽 위"],
  ["topRight", "오른쪽 위"],
  ["bottomRight", "오른쪽 아래"],
  ["bottomLeft", "왼쪽 아래"],
] as const;

const corner = ([x, y]: Radius) =>
  x === y ? `${rounded(x)}px` : `${rounded(x)}px / ${rounded(y)}px`;

function radius(value: Corners): ValueLine[] {
  if (same(CORNERS.map(([key]) => value[key]))) {
    const [x, y] = value.topLeft;
    return one(x === 0 && y === 0 ? "없음" : corner(value.topLeft));
  }
  return CORNERS.map(([key, name]) => ({
    text: `${name} ${corner(value[key])}`,
  }));
}

/** 그림자 하나는 '위치와 번짐' 줄과 '색' 줄이다. */
function shadows(value: Shadow[]): ValueLine[] {
  if (value.length === 0) return one("없음");
  return value.flatMap((shadow) => {
    const { x, y, blur, spread, inset } = shadow;
    const size = [x, y, blur, spread].map((n) => `${rounded(n)}px`).join(" ");
    return [{ text: inset ? `안쪽 ${size}` : size }, colorLine(shadow.color)];
  });
}

const PROPERTIES: {
  [P in ComparedProperty]: PropertyText<ComparedValues[P]>;
} = {
  x: { label: "가로 위치", lines: px },
  y: { label: "세로 위치", lines: px },
  width: { label: "너비", lines: px },
  height: { label: "높이", lines: px },
  offsetY: { label: "위 간격", lines: px },
  textX: { label: "글자 가로", lines: px },
  textY: { label: "글자 세로", lines: px },
  content: {
    label: "글자",
    lines: (value) => one(value === null ? "입력됨" : value || "없음"),
  },
  color: { label: "글자색", lines: color },
  fonts: { label: "글꼴", lines: list },
  fontSize: { label: "글자 크기", lines: px },
  fontWeight: { label: "굵기", lines: (value) => one(String(value)) },
  letterSpacing: { label: "글자 간격", lines: px },
  underline: { label: "밑줄", lines: presence },
  truncated: { label: "잘림", lines: presence },
  background: { label: "배경", lines: color },
  borders: { label: "테두리", lines: borders },
  radius: { label: "둥글기", lines: radius },
  shadows: { label: "그림자", lines: shadows },
  opacity: {
    label: "불투명도",
    lines: (value) => one(`${rounded(value * 100)}%`),
  },
  filters: { label: "필터", lines: list },
  transforms: { label: "변형", lines: list },
  pseudoElement: { label: "가상 요소", lines: presence },
  covered: { label: "가려짐", lines: presence },
};

export function propertyLabel(property: ComparedProperty): string {
  return PROPERTIES[property].label;
}

export function valueLines<P extends ComparedProperty>(
  property: P,
  value: ComparedValues[P],
): ValueLine[] {
  return PROPERTIES[property].lines(value);
}
