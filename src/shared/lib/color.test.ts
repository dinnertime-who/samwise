import { describe, expect, it } from "vitest";
import { parseHex } from "./color";

describe("parseHex", () => {
  it("여러 표기를 #rrggbb 로 맞춘다", () => {
    expect(parseHex(" 2563EB ")).toBe("#2563eb");
    expect(parseHex("#Fa0")).toBe("#ffaa00");
  });

  it("빈칸은 없음, 색이 아니면 받지 않는다", () => {
    expect(parseHex("")).toBeNull();
    expect(parseHex("#12345")).toBeUndefined();
    expect(parseHex("red")).toBeUndefined();
  });
});
