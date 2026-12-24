import { describe, expect, test } from "vitest";
import {
  checkConnection,
  checkElementDeletion,
  createConnection,
  createElement,
  createScenario,
  createStep,
  executionOrder,
  findRunProblems,
  type ScenarioDocument,
  type WorkspaceContents,
} from "./index.ts";
import {
  component,
  container,
  PROJECT,
  page,
  ref,
  workspace,
} from "./test-fixtures.ts";

const click = (target: string) => ({ type: "click" as const, target });

/** 로그인 페이지의 버튼을 눌러 홈으로 가는 시나리오 */
function loginFlow() {
  const form = component(PROJECT, "form", {
    root: container("submit"),
    submit: createElement("Button"),
  });
  const login = page("login", { root: container("form"), form: ref("form") });
  const home = page("home", { root: container() });
  const first = { ...createStep("login"), id: "s1" };
  const second = { ...createStep("home"), id: "s2" };
  const scenario: ScenarioDocument = {
    ...createScenario({ name: "로그인" }),
    id: "flow",
    startStepId: "s1",
    steps: [second, first],
    connections: [createConnection("s1", "s2", [click("form/submit")])],
  };
  const contents = workspace([form], [login, home]);
  contents.projects[0].scenarios = [scenario];
  return { contents, scenario, login };
}

const problemsOf = (contents: WorkspaceContents) =>
  findRunProblems(contents, { projectId: PROJECT, scenarioId: "flow" }).map(
    (problem) => problem.reason,
  );

describe("연결 규칙", () => {
  test("두 번째 선, 시작 단계로 들어오는 선, 되돌아오는 선을 막는다", () => {
    const { scenario } = loginFlow();
    scenario.steps.push(
      { ...createStep("home"), id: "s3" },
      { ...createStep("home"), id: "s4" },
    );

    expect(checkConnection(scenario, "s1", "s3")).toEqual({
      reason: "outgoingExists",
    });
    expect(checkConnection(scenario, "s3", "s2")).toEqual({
      reason: "incomingExists",
    });
    expect(checkConnection(scenario, "s2", "s1")).toEqual({
      reason: "intoStart",
    });
    expect(checkConnection(scenario, "s3", "s3")).toEqual({ reason: "cycle" });
    expect(checkConnection(scenario, "s2", "s3")).toBeNull();
  });

  test("실행 순서는 시작 단계에서 연결을 따라간 순서다", () => {
    const { scenario, contents } = loginFlow();

    expect(executionOrder(scenario)).toEqual(["s1", "s2"]);
    expect(problemsOf(contents)).toEqual([]);
  });

  test("규칙에 어긋난 파일은 재생과 검수를 막는다", () => {
    const { scenario, contents } = loginFlow();
    scenario.connections.push(
      createConnection("s2", "s1", [click("form/submit")]),
    );

    expect(problemsOf(contents)).toEqual(
      expect.arrayContaining(["intoStart", "cycle"]),
    );
    expect(executionOrder(scenario)).toEqual(["s1", "s2"]);
  });

  test("이어지지 않은 노드와 행동 없는 연결을 막는다", () => {
    const { scenario, contents } = loginFlow();
    scenario.steps.push({ ...createStep("home"), id: "s3" });
    scenario.connections[0].actions = [];

    expect(problemsOf(contents)).toEqual(["unconnected", "actionNeeded"]);
  });

  test("끊긴 참조와 그리지 못한 자리를 막는다", () => {
    const { scenario, contents } = loginFlow();
    scenario.connections[0].actions = [click("gone")];
    scenario.roleId = "nobody";
    contents.components = [];

    expect(problemsOf(contents)).toEqual([
      "missingRole",
      "unresolvedPlace",
      "missingElement",
    ]);
  });

  test("로그인한 상태로 시작하는데 로그인 시나리오가 없으면 막는다", () => {
    const { scenario, contents } = loginFlow();
    scenario.startLoggedIn = true;

    expect(problemsOf(contents)).toEqual(["noLoginScenario"]);
  });

  test("시나리오가 가리키는 묶음 안의 요소는 지울 수 없다", () => {
    const { contents } = loginFlow();
    const target = {
      kind: "component",
      projectId: PROJECT,
      id: "form",
    } as const;

    expect(checkElementDeletion(contents, target, "submit")).toMatchObject({
      ok: false,
      reason: "inUse",
      users: [{ type: "action", path: "form/submit" }],
    });
  });
});
