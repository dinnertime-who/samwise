import { describe, expect, it } from "vitest";
import {
  type Action,
  createConnection,
  createScenario,
  createStep,
} from "../../../shared/ui-spec";
import { fillText, frameAt, MASKED_PASSWORD, playbackOf } from "./playback.ts";

const ACCOUNT: Action[] = [
  { type: "fill", target: "name", value: { type: "accountName" } },
  { type: "fill", target: "password", value: { type: "accountPassword" } },
  { type: "click", target: "login" },
];

/** 로그인 → 대시보드 → 사용자 관리. 파일에는 단계가 실행 순서와 다르게 적혀 있다. */
function scenario() {
  const [a, b, c] = ["login", "dashboard", "users"].map((page) =>
    createStep(page),
  );
  if (!(a && b && c)) throw new Error("steps");
  return {
    ...createScenario({ name: "관리자" }),
    startStepId: a.id,
    steps: [c, a, b],
    connections: [
      {
        ...createConnection(b.id, c.id),
        actions: [{ type: "click" as const, target: "menu" }],
      },
      { ...createConnection(a.id, b.id), actions: ACCOUNT },
    ],
  };
}

describe("행동의 수에서 재생 화면 계산", () => {
  const playback = playbackOf(scenario());

  it("그 페이지에서 채운 값을 쌓고, 페이지를 떠나면 비운다", () => {
    expect(frameAt(playback, 0)).toMatchObject({ step: 0, filled: {} });
    expect(frameAt(playback, 2)).toMatchObject({
      step: 0,
      filled: {
        name: { type: "accountName" },
        password: { type: "accountPassword" },
      },
      next: { type: "click", target: "login" },
    });
    expect(frameAt(playback, 3)).toMatchObject({
      step: 1,
      filled: {},
      next: { target: "menu" },
      done: false,
    });
  });

  it("마지막 행동 뒤에 마지막 단계에서 끝나고, 범위를 벗어난 수는 맞춘다", () => {
    expect(frameAt(playback, 99)).toMatchObject({
      count: 4,
      step: 2,
      next: null,
      done: true,
    });
    expect(frameAt(playback, -1).count).toBe(0);
    expect(playback.steps.map((step) => step.pageId)).toEqual([
      "login",
      "dashboard",
      "users",
    ]);
  });

  it("단계가 하나면 끝낼 것이 없다", () => {
    const step = createStep("login");
    const one = playbackOf({
      ...createScenario({ name: "하나" }),
      startStepId: step.id,
      steps: [step],
    });
    expect(frameAt(one, 0)).toMatchObject({ total: 0, done: false });
  });

  it("비밀번호는 정해진 가림 글자다", () => {
    expect(fillText({ type: "accountPassword" }, "admin")).toBe(
      MASKED_PASSWORD,
    );
    expect(fillText({ type: "accountName" }, "admin")).toBe("admin");
  });
});
