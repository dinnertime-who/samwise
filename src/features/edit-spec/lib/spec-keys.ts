import type { MoveDirection } from "../model/operations.ts";

const ARROWS: Record<string, MoveDirection> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "out",
  ArrowRight: "in",
};

export interface KeyActions {
  enter(): void;
  up(): void;
  remove(): void;
  move(direction: MoveDirection): void;
}

interface KeyLike {
  key: string;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

/** 요소 목록과 캔버스가 함께 쓰는 키. 처리했으면 참. */
export function handleSpecKey(event: KeyLike, actions: KeyActions): boolean {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return false;
  if (event.altKey) {
    const direction = ARROWS[event.key];
    if (direction) actions.move(direction);
    return direction !== undefined;
  }
  const run = {
    Enter: actions.enter,
    Escape: actions.up,
    Delete: actions.remove,
    Backspace: actions.remove,
  }[event.key];
  run?.();
  return run !== undefined;
}
