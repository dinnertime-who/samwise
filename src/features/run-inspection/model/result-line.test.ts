import { describe, expect, it } from "vitest";
import type { RunResult } from "../../../shared/inspection/index.ts";
import { resultLine } from "./result-line.ts";

const result = (values: Partial<RunResult>) =>
  ({
    verdict: "failed",
    uncheckedCount: 0,
    failure: null,
    pages: [
      { stepId: "s2", pageName: "대시보드", screen: { failures: [{}, {}] } },
    ],
    ...values,
  }) as RunResult;

describe("결과 한 줄", () => {
  it("동작 실패는 도착할 페이지와 이유를 적는다", () => {
    const failure = {
      login: false,
      at: {
        type: "connection",
        connectionId: "c1",
        fromStepId: "s1",
        toStepId: "s2",
      },
      reason: { kind: "pathNotReached" },
    } as RunResult["failure"];
    expect(resultLine(result({ failure })).detail).toBe(
      "대시보드: 그 주소에 도착하지 못했습니다",
    );
  });

  it("동작이 끝까지 됐으면 다른 곳의 수를 적는다", () => {
    expect(resultLine(result({}))).toEqual({
      passed: false,
      detail: "설계와 다른 곳 2개",
    });
  });
});
