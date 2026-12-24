import { describe, expect, test } from "vitest";
import type { RunProblem, ScenarioDocument } from "../../../shared/ui-spec";
import { connectionIssues, stepIssues } from "./graph.ts";

const scenario: ScenarioDocument = {
  formatVersion: 1,
  id: "scenario",
  name: "로그인",
  startStepId: "a",
  startLoggedIn: false,
  viewport: { width: 1440, height: 900 },
  steps: [
    { id: "a", pageId: "p", position: { x: 0, y: 0 }, expectations: [] },
    { id: "b", pageId: "q", position: { x: 1, y: 0 }, expectations: [] },
  ],
  connections: [
    {
      id: "line",
      from: "a",
      to: "b",
      actions: [{ type: "click", target: "gone" }],
    },
  ],
};

describe("없는 요소를 가리키는 행동", () => {
  const problem: RunProblem = {
    reason: "missingElement",
    stepId: "a",
    path: "gone",
    scenarioId: "scenario",
  };

  test("단계와 그 연결에 모두 보인다", () => {
    expect(stepIssues([problem], scenario, "a")).toEqual([problem]);
    expect(connectionIssues([problem], scenario, "line")).toEqual([problem]);
  });
});
