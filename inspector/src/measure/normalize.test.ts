import { describe, expect, it } from "vitest";
import { toBorder, toCorners, toShadows } from "./normalize.ts";

const button = { x: 0, y: 0, width: 100, height: 44 };

describe("같은 모양은 같은 값", () => {
  it("높이 44px 버튼의 22px과 9999px은 같은 둥글기다", () => {
    const corners = (value: string) => toCorners(Array(4).fill(value), button);
    expect(corners("9999px")).toEqual(corners("22px"));
    expect(corners("3.35544e+07px")).toEqual(corners("22px"));
    expect(corners("6px")).not.toEqual(corners("22px"));
  });

  it("비율 둥글기는 요소 크기로 푼다", () => {
    const circle = { x: 0, y: 0, width: 40, height: 40 };
    expect(toCorners(Array(4).fill("50%"), circle)).toEqual(
      toCorners(Array(4).fill("20px"), circle),
    );
  });

  it.each([
    ["두께 0", "0px", "solid", "color(srgb 1 0 0)"],
    ["선 없음", "3px", "none", "color(srgb 1 0 0)"],
    ["투명한 선", "1px", "solid", "color(srgb 0 0 0 / 0)"],
  ])("%s인 테두리는 없는 것이다", (_, width, style, color) => {
    expect(toBorder({ width, style, color })).toBeNull();
  });

  it("투명하거나 크기가 없는 그림자는 없는 것이다", () => {
    const shadow = (color: string, lengths: number[]) => ({
      color,
      lengths,
      inset: false,
    });
    expect(
      toShadows([
        shadow("color(srgb 0 0 0 / 0)", [0, 4, 6, 0]),
        shadow("color(srgb 0 0 0 / 0.1)", [0, 0, 0, 0]),
      ]),
    ).toEqual([]);
  });
});
