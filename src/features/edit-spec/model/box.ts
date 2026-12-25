/** 부모 안쪽의 왼쪽 위에서 센, 돌리기 전의 자리와 크기 */
export type Box = { x: number; y: number; width: number; height: number };

export type Point = { x: number; y: number };

/** 요소마다 지금 그려진 자리. 그리지 않았으면 null */
export type BoxOf = (path: string) => Box | null;

const RADIAN = Math.PI / 180;

export const centerOf = ({ x, y, width, height }: Box): Point => ({
  x: x + width / 2,
  y: y + height / 2,
});

/** 시계 방향으로 돌린 방향과 길이 */
export function rotate({ x, y }: Point, degrees: number): Point {
  if (degrees === 0) return { x, y };
  const cos = Math.cos(degrees * RADIAN);
  const sin = Math.sin(degrees * RADIAN);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** 두 점을 모서리로 하는 상자 */
export function boxBetween(from: Point, to: Point): Box {
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    width: Math.abs(to.x - from.x),
    height: Math.abs(to.y - from.y),
  };
}

/** 모두 담는 가장 작은 상자 */
export function boundsOf(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

export const roundBox = (box: Box): Box => ({
  x: Math.round(box.x),
  y: Math.round(box.y),
  width: Math.round(box.width),
  height: Math.round(box.height),
});
