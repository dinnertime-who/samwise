import { useEffect, useRef, useState } from "react";
import { inOverlay, modalOpen } from "../../../../shared/lib/overlay.ts";
import {
  arrowOf,
  type CanvasShortcut,
  canvasShortcutOf,
  shortcutOf,
} from "../../lib/shortcuts.ts";
import { handleSpecKey } from "../../lib/spec-keys.ts";
import { commandsFor } from "../commands.ts";
import { runShortcut } from "../run-shortcut.ts";
import type { SpecEditor } from "../use-spec-editor.ts";

const TYPING = "input, textarea, [role=combobox]";

type Held = { space: boolean; alt: boolean };

/** 누르고 있는 동안만 뜻이 있는 키 */
function heldBy(event: KeyboardEvent): keyof Held | null {
  if (event.key === "Alt") return "alt";
  return event.code === "Space" ? "space" : null;
}

/** 이 화면의 다른 것이 받을 키인지. 도구 막대의 버튼은 Space와 Enter를 스스로 쓴다. */
function belongsElsewhere(event: KeyboardEvent): boolean {
  const target = event.target as Element;
  if (target.closest(TYPING) || inOverlay(target) || modalOpen()) return true;
  const presses = event.code === "Space" || event.key === "Enter";
  return presses && target.closest("button") !== null;
}

/**
 * 목록과 패널에 초점이 있어도 듣는 키. 화살표, Enter, Esc, Space, 지우기는 초점이 있는 것이
 * 쓰므로 뺀다.
 */
const ANYWHERE = /^(Key|Digit|Bracket|Equal|Minus)/;

type Handlers = {
  editor: SpecEditor;
  onCanvas(shortcut: CanvasShortcut): void;
  /** 글자를 가진 요소면 고치기 시작하고 참 */
  onEnter(): boolean;
  /** 도구를 내려놓았으면 참 */
  onEscape(): boolean;
};

function handle(event: KeyboardEvent, handlers: Handlers): boolean {
  const { editor } = handlers;
  const commands = commandsFor(editor);
  const canvas = canvasShortcutOf(event);
  if (canvas) {
    handlers.onCanvas(canvas);
    return true;
  }
  const arrow = arrowOf(event);
  if (arrow) {
    commands.arrow(arrow.axis, arrow.step, arrow.distance);
    return commands.keys.length > 0;
  }
  const shortcut = shortcutOf(event);
  if (shortcut === "enter") {
    if (!handlers.onEnter()) commands.selectChildren();
    return true;
  }
  if (shortcut === "clear" && handlers.onEscape()) return true;
  if (shortcut) {
    runShortcut(shortcut, commands);
    return true;
  }
  // ⌥와 화살표로 차례와 부모를 바꾸는 키는 요소 목록과 같다.
  return handleSpecKey(event, {
    enter: () => {},
    up: () => {},
    remove: () => {},
    move: editor.move,
  });
}

/** 작업 영역의 키. 누르고 있는 Space와 ⌥를 돌려준다. */
export function useCanvasKeys(area: HTMLElement | null, handlers: Handlers) {
  const latest = useRef(handlers);
  latest.current = handlers;
  const [held, setHeld] = useState<Held>({ space: false, alt: false });

  useEffect(() => {
    const main = area?.closest("main");
    if (!main) return;
    const hold = (key: keyof Held, down: boolean) =>
      setHeld((now) => (now[key] === down ? now : { ...now, [key]: down }));
    const controller = new AbortController();
    const { signal } = controller;
    main.addEventListener(
      "keydown",
      (event) => {
        if (belongsElsewhere(event)) return;
        const key = heldBy(event);
        if (key) hold(key, true);
        if (key === "space" || handle(event, latest.current)) {
          event.preventDefault();
        }
      },
      { signal },
    );
    // 목록이 글자로 항목을 찾기 전에 받는다.
    window.addEventListener(
      "keydown",
      (event) => {
        const target = event.target as Node;
        if (main.contains(target) || !ANYWHERE.test(event.code)) return;
        if (belongsElsewhere(event) || !handle(event, latest.current)) return;
        event.preventDefault();
        event.stopPropagation();
      },
      { signal, capture: true },
    );
    const release = () => setHeld({ space: false, alt: false });
    window.addEventListener(
      "keyup",
      (event) => {
        const key = heldBy(event);
        if (key) hold(key, false);
      },
      { signal },
    );
    window.addEventListener("blur", release, { signal });
    return () => controller.abort();
  }, [area]);

  return held;
}
