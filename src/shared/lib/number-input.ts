/** 숫자 입력칸의 글자를 값으로 바꾸는 규칙. */

export type Range = { min?: number; max?: number };

export function clamp(value: number, { min, max }: Range): number {
  return Math.min(Math.max(value, min ?? -Infinity), max ?? Infinity);
}

/** 숫자가 아니면 null. 범위 밖이면 가까운 끝값. */
export function parseNumber(text: string, range: Range = {}): number | null {
  const trimmed = text.trim();
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  return clamp(Number(trimmed), range);
}

/** ↑↓ 는 1, ⇧ 와 함께면 10. 지금 글자가 숫자가 아니면 fallback 에서 센다. */
export function stepNumber(
  text: string,
  {
    direction,
    large,
    fallback,
    ...range
  }: Range & { direction: 1 | -1; large: boolean; fallback: number },
): number {
  const base = parseNumber(text) ?? fallback;
  const next = base + direction * (large ? 10 : 1);
  // 0.1 + 0.2 꼴의 꼬리를 없앤다.
  return clamp(Math.round(next * 1000) / 1000, range);
}
