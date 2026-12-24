import { describe, expect, it } from "vitest";
import type { RunPlan } from "../../../shared/inspection/index.ts";
import { changeGroups } from "./plan-view.ts";

function plan(selector: string | null, typed: string): RunPlan {
  const target = {
    key: "submit",
    type: "Button" as const,
    text: "로그인",
    selector,
  };
  const shown = { path: "submit", name: "로그인" };
  const value = { type: "text" as const, text: typed };
  const step = { pageId: "login", path: "/login", expectations: [] };
  return {
    approval: {
      url: "http://localhost:3000",
      accountName: null,
      login: null,
      steps: [
        {
          ...step,
          actions: [
            { type: "fill", target, value },
            { type: "click", target },
          ],
        },
      ],
    },
    display: {
      url: "http://localhost:3000",
      urlFrom: "project",
      accountName: null,
      login: null,
      steps: [
        {
          ...step,
          stepId: "s1",
          pageName: "로그인 페이지",
          actions: [
            { type: "fill", target: shown, value },
            { type: "click", target: shown },
          ],
        },
      ],
    },
  };
}

describe("확인 창의 달라진 것", () => {
  it("처음이면 없다", () => {
    expect(changeGroups(plan(null, "a"), null)).toBeNull();
  });

  it("행동 하나를 바꾸면 그 행동만 앞뒤로 적는다", () => {
    const [group, ...rest] =
      changeGroups(plan(null, "b"), plan(null, "a")) ?? [];
    expect(rest).toEqual([]);
    expect(group?.title).toBe("1. 로그인 페이지");
    expect(group?.lines).toEqual([
      {
        kind: "바뀜",
        subject: "행동",
        text: "로그인에 'a' 입력 → 로그인에 'b' 입력",
      },
    ]);
  });

  it("글이 같으면 대상을 찾는 값의 차이를 덧붙인다", () => {
    const [group] = changeGroups(plan("#new", "a"), plan(null, "a")) ?? [];
    expect(group?.lines.map((line) => line.detail)).toEqual([
      "선택자 없음 → '#new'",
      "선택자 없음 → '#new'",
    ]);
  });

  it("없어진 행동과 새 행동을 따로 적는다", () => {
    const short = plan(null, "a");
    short.approval.steps[0]?.actions.pop();
    short.display.steps[0]?.actions.pop();
    const kinds = (now: RunPlan, before: RunPlan) =>
      changeGroups(now, before)?.[0]?.lines.map((line) => [
        line.kind,
        line.text,
      ]);
    expect(kinds(short, plan(null, "a"))).toEqual([["없어짐", "로그인 누름"]]);
    expect(kinds(plan(null, "a"), short)).toEqual([["추가", "로그인 누름"]]);
  });
});
