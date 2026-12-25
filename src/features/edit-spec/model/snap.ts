import type { Box, Point } from "./box.ts";

/** 맞춘 자리를 알리는 선. `at`은 그 축의 자리, `from`과 `to`는 다른 축의 범위다. */
export type Guide = { axis: "x" | "y"; at: number; from: number; to: number };

type Span = { start: number; size: number };

const spanOf = (box: Box, axis: "x" | "y"): Span =>
  axis === "x"
    ? { start: box.x, size: box.width }
    : { start: box.y, size: box.height };

const lines = ({ start, size }: Span) => [
  start,
  start + size / 2,
  start + size,
];

type Match = { offset: number; at: number; other: Box };

/** `edges`를 다른 상자의 시작, 가운데, 끝 가운데 가장 가까운 것에 맞출 거리 */
function nearest(
  edges: readonly number[],
  others: readonly Box[],
  { axis, reach }: { axis: "x" | "y"; reach: number },
): Match | null {
  let best: Match | null = null;
  for (const other of others) {
    for (const at of lines(spanOf(other, axis))) {
      for (const edge of edges) {
        const offset = at - edge;
        if (Math.abs(offset) > reach) continue;
        if (!best || Math.abs(offset) < Math.abs(best.offset)) {
          best = { offset, at, other };
        }
      }
    }
  }
  return best;
}

function guideFor(match: Match, moved: Box, axis: "x" | "y"): Guide {
  const across = axis === "x" ? "y" : "x";
  const mine = spanOf(moved, across);
  const theirs = spanOf(match.other, across);
  return {
    axis,
    at: match.at,
    from: Math.min(mine.start, theirs.start),
    to: Math.max(mine.start + mine.size, theirs.start + theirs.size),
  };
}

/** 옮기는 상자를 다른 상자의 변과 가운데에 맞춘다. 맞는 것이 없으면 그대로다. */
export function snapMove(
  box: Box,
  others: readonly Box[],
  reach: number,
): { offset: Point; guides: Guide[] } {
  const x = nearest(lines(spanOf(box, "x")), others, { axis: "x", reach });
  const y = nearest(lines(spanOf(box, "y")), others, { axis: "y", reach });
  const offset = { x: x?.offset ?? 0, y: y?.offset ?? 0 };
  const moved = { ...box, x: box.x + offset.x, y: box.y + offset.y };
  return {
    offset,
    guides: [
      ...(x ? [guideFor(x, moved, "x")] : []),
      ...(y ? [guideFor(y, moved, "y")] : []),
    ],
  };
}

/** 끌고 있는 점 하나를 맞춘다. `axes`에 없는 축은 두지 않는다. */
export function snapPoint(
  point: Point,
  others: readonly Box[],
  { reach, axes }: { reach: number; axes: readonly ("x" | "y")[] },
): { point: Point; guides: Guide[] } {
  const next = { ...point };
  const matches = axes.flatMap((axis) => {
    const match = nearest([point[axis]], others, { axis, reach });
    if (match) next[axis] = match.at;
    return match ? [{ axis, match }] : [];
  });
  const at = { x: next.x, y: next.y, width: 0, height: 0 };
  return {
    point: next,
    guides: matches.map(({ axis, match }) => guideFor(match, at, axis)),
  };
}
