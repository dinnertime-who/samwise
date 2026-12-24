/** `#rrggbb` 소문자로 맞춘다. 비어 있으면 null(없음), 색이 아니면 undefined. */
export function parseHex(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "" || trimmed === "없음") return null;
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  const digits = match?.[1];
  if (!digits) return undefined;
  const long =
    digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits;
  return `#${long.toLowerCase()}`;
}
