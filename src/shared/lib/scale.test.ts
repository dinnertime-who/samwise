import { describe, expect, it } from "vitest";
import { fitScale } from "./scale.ts";

describe("줄여 보이는 비율", () => {
  it("여백을 두고 다 들어가게 줄이며, 키우지는 않는다", () => {
    const size = { width: 1440, height: 900 };
    expect(fitScale(size, { width: 816, height: 816 }, 48)).toBe(0.5);
    expect(fitScale(size, { width: 3000, height: 2000 }, 48)).toBe(1);
    expect(fitScale(size, { width: 3000, height: 546 }, 48)).toBe(0.5);
  });
});
