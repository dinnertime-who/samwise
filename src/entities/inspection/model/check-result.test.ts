import { describe, expect, it } from "vitest";
import { checkResult } from "./check-result.ts";

const whole = {
  formatVersion: 1,
  finishedAt: 1,
  url: "http://localhost:3000",
  specHash: "a",
  pages: [{ stepId: "s1" }],
};

describe("읽은 결과 확인", () => {
  it("더 높은 형식 버전과 깨진 내용은 이유를 달리 적는다", () => {
    expect(checkResult(whole).ok).toBe(true);
    const newer = checkResult({ ...whole, formatVersion: 2 });
    expect(newer).toMatchObject({ ok: false });
    expect(newer.ok || newer.reason).toContain("더 새 버전");
    for (const broken of [null, {}, { ...whole, pages: "x" }]) {
      const read = checkResult(broken);
      expect(read.ok || read.reason).toContain("깨져");
    }
  });
});
