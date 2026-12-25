import { type Box, boxBetween, centerOf, type Point, rotate } from "./box.ts";

/** 손잡이가 있는 쪽. -1은 왼쪽이나 위, 1은 오른쪽이나 아래, 0은 그 축을 바꾸지 않는다. */
export type Grip = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

export const GRIPS: readonly Grip[] = [
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
];

export type ResizeKeys = {
  /** 가로세로 비율을 지킨다 */
  keepRatio: boolean;
  /** 가운데를 두고 양쪽으로 늘린다 */
  fromCenter: boolean;
};

const MIN = 1;

function keepRatio(box: Box, next: { width: number; height: number }, g: Grip) {
  if (box.width === 0 || box.height === 0) return next;
  const ratio = box.width / box.height;
  const byWidth =
    g.y === 0 ||
    (g.x !== 0 && next.width / box.width >= next.height / box.height);
  return byWidth
    ? { width: next.width, height: Math.max(MIN, next.width / ratio) }
    : { width: Math.max(MIN, next.height * ratio), height: next.height };
}

/**
 * 손잡이를 `delta`만큼 끌었을 때의 상자. `delta`는 부모의 축으로 잰 값이고, 돌린 요소는
 * 잡지 않은 쪽이 제자리에 있게 한다.
 */
export function resizeBox(
  box: Box,
  delta: Point,
  { grip, rotation, keys }: { grip: Grip; rotation: number; keys: ResizeKeys },
): Box {
  const own = rotate(delta, -rotation);
  const times = keys.fromCenter ? 2 : 1;
  const wanted = {
    width: Math.max(MIN, box.width + own.x * grip.x * times),
    height: Math.max(MIN, box.height + own.y * grip.y * times),
  };
  // 바꾸지 않는 축은 최소 크기도 적용하지 않는다. 가로선은 높이가 0이다.
  if (grip.x === 0) wanted.width = box.width;
  if (grip.y === 0) wanted.height = box.height;
  const exact = keys.keepRatio ? keepRatio(box, wanted, grip) : wanted;
  const width = Math.round(exact.width);
  const height = Math.round(exact.height);
  const pull = keys.fromCenter ? 0 : 0.5;
  const shift = rotate(
    {
      x: (width - box.width) * grip.x * pull,
      y: (height - box.height) * grip.y * pull,
    },
    rotation,
  );
  const center = centerOf(box);
  return {
    x: center.x + shift.x - width / 2,
    y: center.y + shift.y - height / 2,
    width,
    height,
  };
}

export type LineEnds = { start: Point; end: Point };

export function lineEnds(box: Box, flip: boolean): LineEnds {
  const { x, y, width, height } = box;
  return flip
    ? { start: { x, y: y + height }, end: { x: x + width, y } }
    : { start: { x, y }, end: { x: x + width, y: y + height } };
}

/** 두 끝을 잇는 선의 상자와 기울기 */
export function lineBetween({ start, end }: LineEnds): {
  box: Box;
  flip: boolean;
} {
  const flip = (end.x - start.x) * (end.y - start.y) < 0;
  return { box: boxBetween(start, end), flip };
}

/** `from`에서 45도 단위의 방향으로 가장 가까운 점 */
export function straighten(from: Point, to: Point): Point {
  const step = Math.PI / 4;
  const angle =
    Math.round(Math.atan2(to.y - from.y, to.x - from.x) / step) * step;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return {
    x: from.x + Math.cos(angle) * length,
    y: from.y + Math.sin(angle) * length,
  };
}

/** 그리는 동안의 상자. ⇧는 정사각형, ⌥는 누른 점이 가운데다. */
export function drawnBox(from: Point, to: Point, keys: ResizeKeys): Box {
  let { x, y } = { x: to.x - from.x, y: to.y - from.y };
  if (keys.keepRatio) {
    const side = Math.max(Math.abs(x), Math.abs(y));
    x = x < 0 ? -side : side;
    y = y < 0 ? -side : side;
  }
  const start = keys.fromCenter ? { x: from.x - x, y: from.y - y } : from;
  return boxBetween(start, { x: from.x + x, y: from.y + y });
}
