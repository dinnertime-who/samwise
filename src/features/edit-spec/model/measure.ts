export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MeasureLine {
  /** 선이 가로면 x, 세로면 y 방향의 길이를 잰다. */
  axis: "x" | "y";
  /** 시작점 */
  x: number;
  y: number;
  length: number;
}

interface Surroundings {
  parent: Rect;
  /** 쌓는 방향으로 바로 앞과 뒤의 형제 */
  previous?: Rect;
  next?: Rect;
  direction: "vertical" | "horizontal";
}

const right = (rect: Rect) => rect.left + rect.width;
const bottom = (rect: Rect) => rect.top + rect.height;

/**
 * 바깥까지의 간격. 쌓는 방향으로는 앞뒤 형제까지, 형제가 없으면 부모 가장자리까지 잰다.
 * 다른 방향은 부모 가장자리까지다. 0이면 긋지 않는다.
 */
export function measureLines(
  rect: Rect,
  { parent, previous, next, direction }: Surroundings,
): MeasureLine[] {
  const vertical = direction === "vertical";
  const above = vertical && previous ? bottom(previous) : parent.top;
  const below = vertical && next ? next.top : bottom(parent);
  const before = !vertical && previous ? right(previous) : parent.left;
  const after = !vertical && next ? next.left : right(parent);
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const lines: MeasureLine[] = [
    { axis: "y", x: centerX, y: above, length: rect.top - above },
    { axis: "y", x: centerX, y: bottom(rect), length: below - bottom(rect) },
    { axis: "x", x: before, y: centerY, length: rect.left - before },
    { axis: "x", x: right(rect), y: centerY, length: after - right(rect) },
  ];
  return lines.filter((line) => line.length >= 0.5);
}
