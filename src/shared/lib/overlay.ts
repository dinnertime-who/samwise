/** 다른 화면을 막는 창 */
const MODAL = '[role="dialog"], [role="alertdialog"], dialog[open]';

/** 창과, 그 밖에 화면 위에 뜬 메뉴와 고르기 목록 */
const OVERLAY = `${MODAL}, [role="menu"], [role="listbox"]`;

/** 화면 위에 뜬 것이 받은 입력인지. 그 아래의 화면은 이 입력을 쓰지 않는다. */
export function inOverlay(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(OVERLAY) !== null;
}

export function modalOpen(): boolean {
  return document.querySelector(MODAL) !== null;
}
