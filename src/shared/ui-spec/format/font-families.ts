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

/** 글꼴 파일 없이 브라우저가 정하는 글꼴 이름 */
export function isGenericFamily(family: string): boolean {
  return GENERIC_FAMILIES.has(family);
}
