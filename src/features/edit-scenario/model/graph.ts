/** 시나리오를 그래프의 노드와 연결선에 적는 것으로 바꾼다. */
import { connectionName, pageName } from "../../../shared/lib/scenario-text.ts";
import {
  executionOrder,
  type Id,
  type PageDocument,
  type Position,
  type RunProblem,
  type ScenarioDocument,
} from "../../../shared/ui-spec";
import { actionSummary, expectationLine, type NameOf } from "./summary.ts";

export interface GraphNode {
  id: Id;
  pageId: Id;
  position: Position;
  name: string;
  start: boolean;
  order?: number;
  lines: string[];
  warnings: string[];
}

export interface GraphEdge {
  id: Id;
  from: Id;
  to: Id;
  label: string;
  warning: boolean;
  name: string;
}

const STEP_WARNINGS: Partial<Record<RunProblem["reason"], string>> = {
  unconnected: "연결 안 됨",
  missingPage: "없는 페이지",
  missingElement: "없는 요소를 가리킴",
  unresolvedPlace: "그리지 못한 자리",
  expectationIncomplete: "기대 결과에 대상 필요",
  dynamicPageNeedsExpectation: "URL이 아닌 기대 결과 필요",
  dynamicStartPath: "시작 경로에 ':id'를 쓸 수 없음",
  multipleOutgoing: "나가는 연결이 여럿",
  multipleIncoming: "들어오는 연결이 여럿",
};

/** 이 시나리오의 그 단계에 관한 문제. 로그인 시나리오의 것은 빠진다. */
export function stepIssues(
  problems: RunProblem[],
  scenario: ScenarioDocument,
  stepId: Id,
): RunProblem[] {
  return problems.filter(
    (problem) =>
      problem.scenarioId === scenario.id &&
      "stepId" in problem &&
      problem.stepId === stepId,
  );
}

/** 없는 요소가 연결의 행동이 가리키는 것이면 그 연결. 없는 요소의 문제는 단계로 온다. */
export function actionHolder(
  scenario: ScenarioDocument,
  problem: RunProblem,
): Id | undefined {
  if (problem.reason !== "missingElement") return undefined;
  return scenario.connections.find(
    (line) =>
      line.from === problem.stepId &&
      line.actions.some((action) => action.target === problem.path),
  )?.id;
}

export function connectionIssues(
  problems: RunProblem[],
  scenario: ScenarioDocument,
  connectionId: Id,
): RunProblem[] {
  return problems.filter(
    (problem) =>
      problem.scenarioId === scenario.id &&
      (("connectionId" in problem && problem.connectionId === connectionId) ||
        actionHolder(scenario, problem) === connectionId),
  );
}

export function graphOf({
  scenario,
  pages,
  problems,
  nameOn,
}: {
  scenario: ScenarioDocument;
  pages: readonly PageDocument[];
  problems: RunProblem[];
  /** 그 페이지의 요소 이름 */
  nameOn: (pageId: Id) => NameOf;
}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const order = executionOrder(scenario);
  const nodes = scenario.steps.map((step) => {
    const page = pages.find((item) => item.id === step.pageId);
    const at = order.indexOf(step.id);
    const nameOf = nameOn(step.pageId);
    const warnings = stepIssues(problems, scenario, step.id).flatMap(
      (problem) => STEP_WARNINGS[problem.reason] ?? [],
    );
    return {
      id: step.id,
      pageId: step.pageId,
      position: step.position,
      name: pageName(pages, step.pageId),
      start: step.id === scenario.startStepId,
      ...(at >= 0 && { order: at + 1 }),
      lines: [
        // 도착하면 페이지의 경로는 늘 검사한다. 기대 결과에 따로 적지 않는다.
        ...(page ? [`주소가 ${page.path}`] : []),
        ...step.expectations.map((item) => expectationLine(item, nameOf)),
      ],
      warnings: [...new Set(warnings)],
    };
  });
  const edges = scenario.connections.map((line) => {
    const from = scenario.steps.find((step) => step.id === line.from);
    return {
      id: line.id,
      from: line.from,
      to: line.to,
      label: actionSummary(line.actions, nameOn(from?.pageId ?? "")),
      warning: connectionIssues(problems, scenario, line.id).length > 0,
      name: `${connectionName(scenario, pages, line.id)} 가는 연결`,
    };
  });
  return { nodes, edges };
}
