import { describe, expect, it } from "vitest";
import { approvalChanges } from "./approval-diff.ts";
import type { Approval, ApprovalAction, ApprovalStep } from "./plan.ts";

const click = (
  key: string,
  selector: string | null = null,
): ApprovalAction => ({
  type: "click",
  target: { key, type: "Button", text: key, selector },
});

const step = (pageId: string, ...actions: ApprovalAction[]): ApprovalStep => ({
  pageId,
  path: `/${pageId}`,
  expectations: [],
  actions,
});

const approval = (steps: ApprovalStep[]): Approval => ({
  url: "http://localhost:3000",
  accountName: null,
  steps,
  login: null,
});

const none = { removed: [], added: [] };

describe("확인받은 것과 달라진 곳", () => {
  it("같으면 비어 있다", () => {
    const value = approval([step("a", click("x"))]);
    expect(approvalChanges(value, structuredClone(value))).toEqual({
      url: null,
      accountName: null,
      steps: [],
      login: [],
    });
  });

  it("가운데에 넣은 단계만 새것이고 뒤의 단계는 그대로다", () => {
    const before = approval([step("a", click("x")), step("c")]);
    const after = approval([
      step("a", click("x")),
      step("b", click("y")),
      step("c"),
    ]);
    expect(approvalChanges(before, after).steps).toEqual([
      {
        before: null,
        after: 1,
        pathChanged: false,
        actions: { removed: [], added: [0] },
        expectations: none,
      },
    ]);
  });

  it("끼워 넣은 행동과 바뀐 선택자를 자리로 알린다", () => {
    const before = approval([step("a", click("x"), click("y"))]);
    const after = approval([
      step("a", click("delete"), click("x"), click("y", "#y")),
    ]);
    expect(approvalChanges(before, after).steps[0]?.actions).toEqual({
      removed: [1],
      added: [0, 2],
    });
  });

  it("주소, 계정, 경로, 로그인 준비의 차이를 알린다", () => {
    const before = approval([step("a")]);
    const after: Approval = {
      url: "http://localhost:3000/admin",
      accountName: "me@example.com",
      steps: [{ ...step("a"), path: "/b" }],
      login: [step("login", click("x"))],
    };
    expect(approvalChanges(before, after)).toMatchObject({
      url: { before: before.url, after: after.url },
      accountName: { before: null, after: "me@example.com" },
      steps: [{ before: 0, after: 0, pathChanged: true }],
      login: [{ before: null, after: 0 }],
    });
  });
});
