/** 시나리오의 단계, 연결, 시작을 막는 문제를 부르는 말. */

import {
  type ConnectionRejection,
  executionOrder,
  type Id,
  type PageDocument,
  type RunProblem,
  type ScenarioDocument,
} from "../ui-spec";
import { towardParticle } from "./names.ts";

export function pageName(
  pages: readonly PageDocument[],
  pageId: Id | undefined,
): string {
  const page = pages.find((item) => item.id === pageId);
  if (!page) return "없는 페이지";
  return page.name || "이름 없음";
}

/** '2. 대시보드'. 시작에서 이어지지 않은 단계는 번호가 없다. */
export function stepName(
  scenario: ScenarioDocument,
  pages: readonly PageDocument[],
  stepId: Id,
): string {
  const step = scenario.steps.find((item) => item.id === stepId);
  if (!step) return "없는 단계";
  const order = executionOrder(scenario).indexOf(stepId);
  const name = pageName(pages, step.pageId);
  return order < 0 ? name : `${order + 1}. ${name}`;
}

export function connectionName(
  scenario: ScenarioDocument,
  pages: readonly PageDocument[],
  connectionId: Id,
): string {
  const line = scenario.connections.find((item) => item.id === connectionId);
  if (!line) return "없는 연결";
  const name = (stepId: Id) =>
    pageName(pages, scenario.steps.find((item) => item.id === stepId)?.pageId);
  const to = name(line.to);
  return `${name(line.from)}에서 ${to}${towardParticle(to)}`;
}

const REJECTIONS: Record<ConnectionRejection["reason"], string> = {
  unknownStep: "없는 단계입니다.",
  intoStart: "시작 단계로는 이을 수 없습니다.",
  outgoingExists: "한 단계에서 나가는 연결은 하나입니다.",
  incomingExists:
    "그 단계로 들어오는 연결이 이미 있습니다. 같은 페이지에 다시 오면 새 단계를 놓아 주세요.",
  cycle:
    "되돌아오는 연결은 이을 수 없습니다. 같은 페이지에 다시 오면 새 단계를 놓아 주세요.",
};

export function rejectionText({ reason }: ConnectionRejection): string {
  return REJECTIONS[reason];
}

function sentence(
  problem: RunProblem,
  step: (id: Id) => string,
  line: (id: Id) => string,
): string {
  switch (problem.reason) {
    case "noStart":
      return "시작 단계가 없습니다.";
    case "unconnected":
      return `'${step(problem.stepId)}' 단계가 시작에서 이어지지 않습니다.`;
    case "actionNeeded":
      return `'${line(problem.connectionId)}' 연결의 행동을 채워 주세요.`;
    case "expectationIncomplete":
      return `'${step(problem.stepId)}' 단계의 기대 결과에 대상을 골라 주세요.`;
    case "missingPage":
      return `없는 페이지를 가리키는 단계가 있습니다. (${problem.pageId}.json)`;
    case "missingElement":
      return `'${step(problem.stepId)}' 단계가 없는 요소를 가리킵니다. 대상을 다시 골라 주세요.`;
    case "unresolvedPlace":
      return `'${step(problem.stepId)}' 페이지에 그리지 못한 자리가 있습니다.`;
    case "missingRole":
      return "없는 권한을 가리킵니다. 권한을 다시 골라 주세요.";
    case "missingScenario":
      return "시나리오가 없습니다.";
    case "noLoginScenario":
      return "로그인 시나리오가 없습니다.";
    case "missingLoginScenario":
      return `권한의 로그인 시나리오가 없습니다. (${problem.loginScenarioId}.json)`;
    case "accountWithoutRole":
      return `'${line(problem.connectionId)}' 연결이 계정 값을 씁니다. 권한을 골라 주세요.`;
    case "dynamicStartPath":
      return "시작 페이지의 URL 경로에는 ':id' 같은 바뀌는 자리를 쓸 수 없습니다.";
    case "dynamicPageNeedsExpectation":
      return `'${step(problem.stepId)}' 단계에 URL이 아닌 기대 결과를 더해 주세요.`;
    case "duplicateStepId":
      return "파일에 id가 같은 단계가 있습니다.";
    case "unknownStep":
      return "파일에 없는 단계를 잇는 연결이 있습니다.";
    case "intoStart":
      return "시작 단계로 들어오는 연결이 있습니다. 연결을 지워 주세요.";
    case "multipleOutgoing":
      return `'${step(problem.stepId)}' 단계에서 나가는 연결이 여럿입니다.`;
    case "multipleIncoming":
      return `'${step(problem.stepId)}' 단계로 들어오는 연결이 여럿입니다.`;
    case "cycle":
      return "되돌아오는 연결이 있습니다.";
  }
}

/**
 * 재생과 검수를 막는 문제 하나. 로그인 시나리오의 문제면 `project`의 그 시나리오에서
 * 이름을 찾는다.
 */
export function problemText(
  problem: RunProblem,
  shown: ScenarioDocument,
  project: {
    pages: readonly PageDocument[];
    scenarios: readonly ScenarioDocument[];
  },
): string {
  const own = problem.scenarioId === shown.id;
  const scenario = own
    ? shown
    : (project.scenarios.find((item) => item.id === problem.scenarioId) ??
      shown);
  const text = sentence(
    problem,
    (id) => stepName(scenario, project.pages, id),
    (id) => connectionName(scenario, project.pages, id),
  );
  return own ? text : `로그인 시나리오: ${text}`;
}
