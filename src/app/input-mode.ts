/**
 * 마지막 입력이 마우스면 `<html>`에 `data-pointer`를 둔다. WebKit은 스크립트가 옮긴 초점을
 * 마우스를 쓰는 중에도 `:focus-visible`로 보므로, 스타일이 이것으로 키보드 초점 표시를 가른다.
 */
export function trackInputMode(): void {
  const root = document.documentElement;
  const pointer = () => root.toggleAttribute("data-pointer", true);
  const keyboard = () => root.toggleAttribute("data-pointer", false);
  window.addEventListener("pointerdown", pointer, { capture: true });
  window.addEventListener("keydown", keyboard, { capture: true });
}
