import { describe, expect, test } from "vitest";
import { createRole, createScenario } from "../../../shared/ui-spec";
import {
  addStep,
  connect,
  removeStep,
  retarget,
  setRole,
  setStart,
} from "./operations.ts";

/** 첫째 → 둘째 → 셋째로 이은 시나리오 */
function chain() {
  let document = createScenario({ name: "흐름" });
  const ids: string[] = [];
  for (const page of ["a", "b", "c"]) {
    const added = addStep(document, page, { x: 0, y: 0 });
    document = added.document;
    ids.push(added.stepId);
  }
  const [first = "", second = "", third = ""] = ids;
  for (const [from, to] of [
    [first, second],
    [second, third],
  ] as const) {
    const connected = connect(document, from, to);
    if (connected.ok) document = connected.document;
  }
  return { document, first, second, third };
}

describe("단계 지우기", () => {
  test("이어진 연결도 함께 지운다", () => {
    const { document, first, second } = chain();
    const after = removeStep(document, second);
    expect(after.connections).toEqual([]);
    expect(after.startStepId).toBe(first);
  });

  test("시작 단계를 지우면 그 다음 단계가 시작이 된다", () => {
    const { document, first, second } = chain();
    expect(removeStep(document, first).startStepId).toBe(second);
  });

  test("다음이 없는 시작 단계를 지우면 들어오는 연결이 없는 단계가 시작이 된다", () => {
    const { document, third } = chain();
    const loose = addStep(document, "d", { x: 0, y: 0 });
    const onThird = setStart({ ...loose.document, connections: [] }, third);
    if (!onThird) throw new Error("시작을 옮기지 못했습니다");
    const after = removeStep(onThird, third);
    expect(after.startStepId).toBe(document.steps[0]?.id);
  });

  test("마지막 단계를 지우면 시작이 없다", () => {
    const added = addStep(createScenario({ name: "하나" }), "a", {
      x: 0,
      y: 0,
    });
    expect(removeStep(added.document, added.stepId).startStepId).toBeNull();
  });
});

test("들어오는 연결이 있는 단계는 시작이 될 수 없다", () => {
  const { document, second } = chain();
  expect(setStart(document, second)).toBeNull();
});

test("도착 단계를 바꿔도 행동과 연결의 id는 그대로다", () => {
  const { document, third } = chain();
  const [line] = document.connections;
  const loose = { ...document, connections: line ? [line] : [] };
  const changed = retarget(loose, line?.id ?? "", third);
  expect(changed.ok && changed.document.connections).toEqual([
    { ...line, to: third },
  ]);
});

test("로그인 시나리오가 없는 권한으로 바꾸면 '로그인한 상태로 시작'이 꺼진다", () => {
  const on = { ...createScenario({ name: "흐름" }), startLoggedIn: true };
  const withLogin = { ...createRole("관리자"), loginScenarioId: "login" };
  expect(setRole(on, withLogin).startLoggedIn).toBe(true);
  expect(setRole(on, createRole("손님")).startLoggedIn).toBe(false);
  expect(setRole(on, null)).not.toHaveProperty("roleId");
});
