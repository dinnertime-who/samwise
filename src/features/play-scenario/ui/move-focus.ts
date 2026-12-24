/** 초점을 둔 곳이 없을 때만 옮긴다. 다른 조작 요소를 쓰는 중이면 그대로 둔다. */
export function moveFocus(element: HTMLElement | null | undefined): void {
  const at = document.activeElement;
  if (element && (at === document.body || at === element.closest("main"))) {
    element.focus({ preventScroll: true });
  }
}
