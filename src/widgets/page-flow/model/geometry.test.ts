import { describe, expect, test } from "vitest";
import {
  findSpot,
  nearestInDirection,
  PAGE_GAP,
  type Rect,
} from "./geometry.ts";

const size = { width: 1440, height: 900 };
const at = (x: number, y: number): Rect => ({ x, y, ...size });

/** 두 자리의 가로나 세로 사이가 `PAGE_GAP` 이상이다. */
function apart(a: Rect, b: Rect): boolean {
  return (
    a.x - (b.x + b.width) >= PAGE_GAP ||
    b.x - (a.x + a.width) >= PAGE_GAP ||
    a.y - (b.y + b.height) >= PAGE_GAP ||
    b.y - (a.y + a.height) >= PAGE_GAP
  );
}

describe("findSpot", () => {
  test("비어 있으면 보는 화면 가운데에 놓는다", () => {
    expect(findSpot([], size, { x: 1000, y: 500 })).toEqual({ x: 280, y: 50 });
  });

  test("가운데가 차 있으면 가장 가까운 쪽으로 비켜 놓는다", () => {
    const occupied = [at(0, 0)];
    const spot = findSpot(occupied, size, { x: 720, y: 500 });
    expect(spot).toEqual({ x: 0, y: 900 + PAGE_GAP });
  });

  test("위아래가 같은 거리면 아래에 놓는다", () => {
    const spot = findSpot([at(0, 0)], size, { x: 720, y: 450 });
    expect(spot).toEqual({ x: 0, y: 900 + PAGE_GAP });
  });

  test("사이에 낀 틈이 좁으면 건너뛰고 겹치지 않는 자리를 찾는다", () => {
    const occupied = [at(0, 0), at(1800, 0), at(0, 1300), at(1800, 1300)];
    const spot = { ...findSpot(occupied, size, { x: 1600, y: 1100 }), ...size };
    expect(occupied.every((rect) => apart(spot, rect))).toBe(true);
  });
});

describe("nearestInDirection", () => {
  const here = at(0, 0);
  const right = at(2000, 100);
  const farRight = at(4000, 0);
  const diagonal = at(1700, 3000);
  const all = [here, right, farRight, diagonal];

  test("그 방향에서 가장 가까운 것을 고른다", () => {
    expect(nearestInDirection(all, here, "right")).toBe(right);
    expect(nearestInDirection(all, farRight, "left")).toBe(right);
    expect(nearestInDirection(all, here, "down")).toBe(diagonal);
  });

  test("그 방향에 아무것도 없으면 옮기지 않는다", () => {
    expect(nearestInDirection(all, here, "left")).toBeNull();
    expect(nearestInDirection(all, here, "up")).toBeNull();
  });
});
