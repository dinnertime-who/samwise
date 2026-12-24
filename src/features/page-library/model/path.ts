/**
 * 입력한 URL 경로를 저장할 모양으로 바꾼다. `/`로 시작하고, 비교하지 않는 `?`와 `#`
 * 뒤는 담지 않는다.
 */
export function normalizePagePath(input: string): string {
  const path = input.trim().replace(/[?#].*$/, "");
  return path.startsWith("/") ? path : `/${path}`;
}
