import type { Color, ElementOfType } from "../../../shared/ui-spec/index.ts";
import type { ColorValue } from "../../../shared/ui/index.ts";

type Padding = ElementOfType<"Text">["props"]["padding"];

/**
 * `12`, `12, 24`, `1, 2, 3`, `1, 2, 3, 4`. CSS의 padding처럼 위, 오른쪽, 아래, 왼쪽 순서로
 * 채운다. 음수나 숫자가 아니면 undefined.
 */
export function parsePadding(text: string): Padding | undefined {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  if (parts.length < 1 || parts.length > 4) return undefined;
  if (!parts.every((part) => /^(\d+(\.\d*)?|\.\d+)$/.test(part))) {
    return undefined;
  }
  const [top = 0, right = top, bottom = top, left = right] = parts.map(Number);
  return { top, right, bottom, left };
}

export function formatPadding({ top, right, bottom, left }: Padding): string {
  if (left !== right) return [top, right, bottom, left].join(", ");
  if (top !== bottom) return [top, right, bottom].join(", ");
  return top === right ? `${top}` : `${top}, ${right}`;
}

/** 읽기 전용으로 보여줄 때의 글. 예: '위아래 12, 좌우 24' */
export function describePadding(padding: Padding): string {
  const { top, right, bottom, left } = padding;
  if (top !== bottom || left !== right) return formatPadding(padding);
  return top === right ? `${top}` : `위아래 ${top}, 좌우 ${right}`;
}

export function toColorValue(color: Color | null): ColorValue | null {
  if (color === null) return null;
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7), 16) : 255;
  return {
    hex: color.slice(0, 7),
    opacity: Math.round((alpha / 255) * 100),
  };
}

export function fromColorValue({ hex, opacity }: ColorValue): Color {
  if (opacity >= 100) return hex;
  const alpha = Math.round((opacity / 100) * 255);
  return `${hex}${alpha.toString(16).padStart(2, "0")}`;
}
