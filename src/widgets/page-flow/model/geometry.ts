/** 캔버스 좌표의 자리 계산. */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 페이지 사이에 두는 간격. 줄여 봐도 이름표가 들어간다. */
export const PAGE_GAP = 240;

function tooClose(a: Rect, b: Rect, gap: number): boolean {
  return (
    a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap
  );
}

/**
 * 가운데가 `center`에 가장 가까우면서 다른 자리와 `gap` 넘게 떨어진 왼쪽 위 모서리.
 */
export function findSpot(
  occupied: readonly Rect[],
  size: { width: number; height: number },
  center: { x: number; y: number },
  gap = PAGE_GAP,
): { x: number; y: number } {
  const wanted = {
    x: Math.round(center.x - size.width / 2),
    y: Math.round(center.y - size.height / 2),
  };
  // 가장 가까운 빈자리의 좌표는 원하는 값이거나 어떤 자리에 붙은 값이다.
  const xs = [wanted.x];
  const ys = [wanted.y];
  for (const rect of occupied) {
    xs.push(
      Math.floor(rect.x - gap - size.width),
      Math.ceil(rect.x + rect.width + gap),
    );
    ys.push(
      Math.floor(rect.y - gap - size.height),
      Math.ceil(rect.y + rect.height + gap),
    );
  }
  const candidates = xs.flatMap((x) =>
    ys.map((y) => ({ x, y, far: Math.hypot(x - wanted.x, y - wanted.y) })),
  );
  // 거리가 같으면 아래쪽, 오른쪽을 먼저 쓴다.
  candidates.sort((a, b) => a.far - b.far || b.y - a.y || b.x - a.x);
  // 모든 자리의 바깥쪽 후보가 있으므로 언제나 하나는 비어 있다.
  const found = candidates.find(
    ({ x, y }) =>
      !occupied.some((rect) => tooClose({ x, y, ...size }, rect, gap)),
  );
  return found ? { x: found.x, y: found.y } : wanted;
}

export type Direction = "left" | "right" | "up" | "down";

/**
 * `from`에서 그 방향에 있는 가장 가까운 자리. 방향에서 45도 안쪽을 먼저 보고, 없으면
 * 옆으로 벗어난 것 가운데 고른다. 그 방향에 아무것도 없으면 null.
 */
export function nearestInDirection<T extends Rect>(
  rects: readonly T[],
  from: T,
  direction: Direction,
): T | null {
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const horizontal = direction === "left" || direction === "right";
  const ahead = rects.flatMap((rect) => {
    const dx = rect.x + rect.width / 2 - (from.x + from.width / 2);
    const dy = rect.y + rect.height / 2 - (from.y + from.height / 2);
    const along = (horizontal ? dx : dy) * sign;
    const aside = Math.abs(horizontal ? dy : dx);
    if (rect === from || along <= 0) return [];
    const inside = aside <= along;
    const cost = inside ? Math.hypot(along, aside) : along + 2 * aside;
    return [{ rect, inside, cost }];
  });
  ahead.sort((a, b) => Number(b.inside) - Number(a.inside) || a.cost - b.cost);
  return ahead[0]?.rect ?? null;
}
