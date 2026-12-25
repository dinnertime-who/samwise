/** 요소를 다루는 단축키. 한글 입력기가 켜져 있어도 되도록 글자가 아니라 키의 자리를 본다. */
export type Shortcut =
  | "copy"
  | "cut"
  | "paste"
  | "duplicate"
  | "remove"
  | "group"
  | "ungroup"
  | "stack"
  | "unstack"
  | "front"
  | "forward"
  | "backward"
  | "back"
  | "alignLeft"
  | "alignCenter"
  | "alignRight"
  | "alignTop"
  | "alignMiddle"
  | "alignBottom"
  | "selectAll"
  | "enter"
  | "parent"
  | "clear";

/** 캔버스를 보거나 도구를 고르는 단축키 */
export type CanvasShortcut =
  | "zoomIn"
  | "zoomOut"
  | "zoomFull"
  | "zoomFit"
  | "zoomSelection"
  | "select"
  | "hand"
  | "frame"
  | "rectangle"
  | "ellipse"
  | "line"
  | "text"
  | "button"
  | "input";

export type KeyLike = {
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
};

/** ⌘(다른 운영체제는 Ctrl), ⌥, ⇧ 순서로 앞에 붙인다. */
function chordOf(event: KeyLike): string {
  return [
    (event.metaKey || event.ctrlKey) && "mod",
    event.altKey && "alt",
    event.shiftKey && "shift",
    event.code,
  ]
    .filter(Boolean)
    .join("+");
}

const ELEMENTS: Record<string, Shortcut> = {
  "mod+KeyC": "copy",
  "mod+KeyX": "cut",
  "mod+KeyV": "paste",
  "mod+KeyD": "duplicate",
  Delete: "remove",
  Backspace: "remove",
  "mod+KeyG": "group",
  "mod+alt+KeyG": "group",
  "mod+shift+KeyG": "ungroup",
  "shift+KeyA": "stack",
  "alt+shift+KeyA": "unstack",
  BracketRight: "front",
  "mod+BracketRight": "forward",
  "mod+BracketLeft": "backward",
  BracketLeft: "back",
  "alt+KeyA": "alignLeft",
  "alt+KeyH": "alignCenter",
  "alt+KeyD": "alignRight",
  "alt+KeyW": "alignTop",
  "alt+KeyV": "alignMiddle",
  "alt+KeyS": "alignBottom",
  "mod+KeyA": "selectAll",
  Enter: "enter",
  "shift+Enter": "parent",
  Escape: "clear",
};

const CANVAS: Record<string, CanvasShortcut> = {
  "mod+Equal": "zoomIn",
  "mod+shift+Equal": "zoomIn",
  "mod+Minus": "zoomOut",
  "mod+Digit0": "zoomFull",
  "shift+Digit1": "zoomFit",
  "shift+Digit2": "zoomSelection",
  KeyV: "select",
  KeyH: "hand",
  KeyF: "frame",
  KeyA: "frame",
  KeyR: "rectangle",
  KeyO: "ellipse",
  KeyL: "line",
  KeyT: "text",
  KeyB: "button",
  KeyI: "input",
};

export const shortcutOf = (event: KeyLike): Shortcut | null =>
  ELEMENTS[chordOf(event)] ?? null;

export const canvasShortcutOf = (event: KeyLike): CanvasShortcut | null =>
  CANVAS[chordOf(event)] ?? null;

const ARROWS: Record<string, { axis: "x" | "y"; step: 1 | -1 }> = {
  ArrowLeft: { axis: "x", step: -1 },
  ArrowRight: { axis: "x", step: 1 },
  ArrowUp: { axis: "y", step: -1 },
  ArrowDown: { axis: "y", step: 1 },
};

/** 화살표는 1, ⇧와 함께는 10씩 */
export function arrowOf(event: KeyLike) {
  const arrow = ARROWS[event.code];
  if (!arrow || event.metaKey || event.ctrlKey || event.altKey) return null;
  return { ...arrow, distance: event.shiftKey ? 10 : 1 };
}
