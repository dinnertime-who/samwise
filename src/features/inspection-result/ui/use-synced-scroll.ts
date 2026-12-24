import { type RefObject, useCallback, useRef } from "react";
import { follow } from "../model/frame.ts";

interface Position {
  left: number;
  top: number;
}

const read = (element: Element): Position => ({
  left: element.scrollLeft,
  top: element.scrollTop,
});

const same = (a: Position, b: Position) =>
  Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1;

/** 스크롤 자리를 옮기고, 그 때문에 올 `scroll` 이벤트의 자리를 돌려준다. */
function moveTo(element: Element, { left, top }: Position): Position | null {
  const before = read(element);
  element.scrollLeft = left;
  element.scrollTop = top;
  const after = read(element);
  return same(before, after) ? null : after;
}

/**
 * 두 창을 같은 만큼 굴린다. 창마다 시작 자리가 달라도, 시작에서 옮긴 거리를 맞춘다.
 */
export function useSyncedScroll(
  panes: readonly [
    RefObject<HTMLElement | null>,
    RefObject<HTMLElement | null>,
  ],
) {
  const base = useRef<Position[]>([
    { left: 0, top: 0 },
    { left: 0, top: 0 },
  ]);
  /** 창마다 마지막으로 본 자리 */
  const last = useRef<Position[]>([
    { left: 0, top: 0 },
    { left: 0, top: 0 },
  ]);
  /** 이쪽에서 옮겨서 생긴 이벤트는 따라가지 않는다. */
  const echo = useRef<(Position | null)[]>([null, null]);

  const start = useCallback(
    (positions: readonly [Position, Position]) => {
      positions.forEach((position, index) => {
        const element = panes[index]?.current;
        if (!element) return;
        echo.current[index] = moveTo(element, position);
        base.current[index] = read(element);
        last.current[index] = read(element);
      });
    },
    [panes],
  );

  const onScroll = useCallback(
    (index: 0 | 1) => {
      const element = panes[index].current;
      const other = panes[1 - index]?.current;
      if (!(element && other)) return;
      const expected = echo.current[index];
      echo.current[index] = null;
      const now = read(element);
      const before = last.current[index] as Position;
      last.current[index] = now;
      if (expected && same(expected, now)) return;
      const from = base.current[index] as Position;
      const to = base.current[1 - index] as Position;
      const at = read(other);
      echo.current[1 - index] = moveTo(other, {
        left: follow(
          at.left,
          now.left - before.left,
          to.left + now.left - from.left,
        ),
        top: follow(at.top, now.top - before.top, to.top + now.top - from.top),
      });
    },
    [panes],
  );

  return { start, onScroll };
}
