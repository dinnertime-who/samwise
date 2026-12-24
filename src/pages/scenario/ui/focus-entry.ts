/** 화면에 들어오며 초점을 잃었으면 그 안의 첫 버튼에 둔다. */
export function focusEntry(element: HTMLElement | null): void {
  if (element && document.activeElement === document.body) {
    element.querySelector("button")?.focus();
  }
}
