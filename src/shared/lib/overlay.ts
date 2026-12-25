/** 다른 화면을 막는 창 */
const MODAL = '[role="dialog"], [role="alertdialog"], dialog[open]';

export function modalOpen(): boolean {
  return document.querySelector(MODAL) !== null;
}
