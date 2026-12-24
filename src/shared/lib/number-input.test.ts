import { describe, expect, it } from "vitest";
import { parseNumber, stepNumber } from "./number-input";

describe("parseNumber", () => {
  it("숫자가 아니면 받지 않는다", () => {
    for (const text of ["", " ", "12px", "1e3", "-", "Infinity"]) {
      expect(parseNumber(text)).toBeNull();
    }
  });

  it("범위 밖은 끝값으로 맞춘다", () => {
    expect(parseNumber(" 120 ", { max: 100 })).toBe(100);
    expect(parseNumber("-4", { min: 0 })).toBe(0);
    expect(parseNumber("1.5")).toBe(1.5);
  });
});

describe("stepNumber", () => {
  const up = { direction: 1 as const, large: false, fallback: 0 };

  it("1 씩, ⇧ 로 10 씩 움직이고 범위를 넘지 않는다", () => {
    expect(stepNumber("44", up)).toBe(45);
    expect(stepNumber("44", { ...up, large: true })).toBe(54);
    expect(stepNumber("5", { ...up, direction: -1, large: true, min: 0 })).toBe(
      0,
    );
    expect(stepNumber("1.1", up)).toBe(2.1);
  });

  it("숫자가 아닌 글자에서는 fallback 부터 센다", () => {
    expect(stepNumber("abc", { ...up, fallback: 16 })).toBe(17);
  });
});
