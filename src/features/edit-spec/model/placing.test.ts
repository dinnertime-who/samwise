import { describe, expect, test } from "vitest";
import type { Box } from "./box.ts";
import {
  drawnBox,
  lineBetween,
  lineEnds,
  resizeBox,
  straighten,
} from "./resize.ts";
import { snapMove, snapPoint } from "./snap.ts";

const box = (x: number, y: number, width: number, height: number): Box => ({
  x,
  y,
  width,
  height,
});
const plain = { keepRatio: false, fromCenter: false };

describe("맞춤", () => {
  const other = box(100, 0, 50, 50);

  test("가까운 변에 붙고, 두 상자를 잇는 선을 알린다", () => {
    const { offset, guides } = snapMove(box(97, 80, 20, 20), [other], 5);

    expect(offset).toEqual({ x: 3, y: 0 });
    expect(guides).toEqual([{ axis: "x", at: 100, from: 0, to: 100 }]);
  });

  test("가운데끼리도 맞춘다", () => {
    expect(snapMove(box(113, 200, 20, 20), [other], 5).offset.x).toBe(2);
  });

  test("닿지 않는 거리면 그대로다", () => {
    expect(snapMove(box(300, 300, 20, 20), [other], 5)).toEqual({
      offset: { x: 0, y: 0 },
      guides: [],
    });
  });

  test("점은 고른 축만 맞춘다", () => {
    const at = { x: 98, y: 48 };
    const found = snapPoint(at, [other], { reach: 5, axes: ["y"] });

    expect(found.point).toEqual({ x: 98, y: 50 });
  });
});

describe("크기 바꾸기", () => {
  const start = box(10, 10, 100, 50);

  test("왼쪽 위를 끌면 오른쪽 아래가 제자리다", () => {
    const next = resizeBox(
      start,
      { x: 20, y: 10 },
      { grip: { x: -1, y: -1 }, rotation: 0, keys: plain },
    );

    expect(next).toEqual(box(30, 20, 80, 40));
  });

  test("⇧는 비율을 지키고 ⌥는 가운데를 지킨다", () => {
    const grip = { x: 1, y: 1 } as const;

    expect(
      resizeBox(
        start,
        { x: 100, y: 0 },
        { grip, rotation: 0, keys: { ...plain, keepRatio: true } },
      ),
    ).toEqual(box(10, 10, 200, 100));
    expect(
      resizeBox(
        start,
        { x: 10, y: 5 },
        { grip, rotation: 0, keys: { ...plain, fromCenter: true } },
      ),
    ).toEqual(box(0, 5, 120, 60));
  });

  test("돌린 요소는 돌린 방향으로 늘고 잡지 않은 변이 제자리다", () => {
    // 90도 돌리면 요소의 오른쪽은 화면의 아래다.
    const next = resizeBox(
      start,
      { x: 0, y: 40 },
      { grip: { x: 1, y: 0 }, rotation: 90, keys: plain },
    );

    expect(next.width).toBe(140);
    expect(next.height).toBe(50);
    // 가운데가 화면에서 아래로 20 내려간다.
    expect(next.x + next.width / 2).toBeCloseTo(60);
    expect(next.y + next.height / 2).toBeCloseTo(55);
  });

  test("뒤집히지 않고 1에서 멈춘다", () => {
    const next = resizeBox(
      start,
      { x: -500, y: 0 },
      { grip: { x: 1, y: 0 }, rotation: 0, keys: plain },
    );

    expect(next).toEqual(box(10, 10, 1, 50));
  });
});

describe("그리기", () => {
  test("어느 쪽으로 끌어도 상자가 된다", () => {
    const from = { x: 50, y: 50 };

    expect(drawnBox(from, { x: 20, y: 70 }, plain)).toEqual(
      box(20, 50, 30, 20),
    );
    expect(
      drawnBox(from, { x: 20, y: 60 }, { ...plain, keepRatio: true }),
    ).toEqual(box(20, 50, 30, 30));
  });

  test("선은 두 끝에서 상자를 만들고, 상자에서 두 끝을 되찾는다", () => {
    const line = lineBetween({ start: { x: 0, y: 40 }, end: { x: 30, y: 0 } });

    expect(line).toEqual({ box: box(0, 0, 30, 40), flip: true });
    expect(lineEnds(line.box, line.flip)).toEqual({
      start: { x: 0, y: 40 },
      end: { x: 30, y: 0 },
    });
  });

  test("⇧를 누른 선은 45도 단위로 곧게 편다", () => {
    const end = straighten({ x: 0, y: 0 }, { x: 100, y: 8 });

    expect(end.y).toBeCloseTo(0);
  });
});
