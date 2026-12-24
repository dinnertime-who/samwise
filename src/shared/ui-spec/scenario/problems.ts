import { isWithinPath } from "../element-path.ts";
import { expandSpec } from "../expand/expand.ts";
import { pageHost } from "../expand/hosts.ts";
import type { Expansion, Unresolved } from "../expand/types.ts";
import type {
  Action,
  Connection,
  PageDocument,
  ScenarioDocument,
  Step,
} from "../format/documents.ts";
import type { ElementPath, Id } from "../format/primitives.ts";
import {
  findProject,
  type ProjectContents,
  type WorkspaceContents,
} from "../library/workspace.ts";
import { own } from "../record.ts";
import {
  type ConnectionViolation,
  executionOrder,
  findConnectionViolations,
} from "./graph.ts";

export type ScenarioProblem =
  | ConnectionViolation
  | { reason: "noStart" }
  | { reason: "unconnected"; stepId: Id }
  | { reason: "actionNeeded"; connectionId: Id }
  | { reason: "expectationIncomplete"; stepId: Id; index: number }
  | { reason: "missingPage"; stepId: Id; pageId: Id }
  | { reason: "missingElement"; stepId: Id; path: ElementPath }
  | { reason: "missingRole"; roleId: Id }
  | { reason: "missingScenario" }
  | { reason: "missingLoginScenario"; loginScenarioId: Id }
  | { reason: "noLoginScenario" }
  | { reason: "accountWithoutRole"; connectionId: Id }
  | { reason: "dynamicStartPath"; stepId: Id }
  | { reason: "dynamicPageNeedsExpectation"; stepId: Id }
  | { reason: "unresolvedPlace"; stepId: Id; pageId: Id; place: Unresolved };

/** scenarioId는 문제가 있는 시나리오다. 로그인 준비의 문제면 로그인 시나리오다. */
export type RunProblem = ScenarioProblem & { scenarioId: Id };

interface Check {
  workspace: WorkspaceContents;
  project: ProjectContents;
  scenario: ScenarioDocument;
  hasRole: boolean;
}

interface StepPage {
  step: Step;
  page: PageDocument;
  expansion: Expansion;
}

const DYNAMIC_SEGMENT = /\/:[^/]+/;

const isFilled = (action: Action) =>
  action.target !== null && (action.type === "click" || action.value !== null);

const usesAccount = (action: Action) =>
  action.type === "fill" &&
  (action.value?.type === "accountName" ||
    action.value?.type === "accountPassword");

function connectionProblems(
  { hasRole }: Check,
  connection: Connection,
): ScenarioProblem[] {
  const { id: connectionId, actions } = connection;
  const problems: ScenarioProblem[] = [];
  if (actions.length === 0 || !actions.every(isFilled)) {
    problems.push({ reason: "actionNeeded", connectionId });
  }
  if (!hasRole && actions.some(usesAccount)) {
    problems.push({ reason: "accountWithoutRole", connectionId });
  }
  return problems;
}

/** 이 단계의 페이지에서 가리키는 요소: 기대 결과와 나가는 연결의 행동 */
function stepTargets({ scenario }: Check, step: Step): ElementPath[] {
  const actions = scenario.connections
    .filter((line) => line.from === step.id)
    .flatMap((line) => line.actions);
  return [...step.expectations, ...actions].flatMap((item) =>
    "target" in item && item.target !== null ? [item.target] : [],
  );
}

function targetProblems(
  check: Check,
  { step, expansion }: StepPage,
): ScenarioProblem[] {
  const isMissing = (path: ElementPath) =>
    !own(expansion.spec.elements, path) &&
    !expansion.unresolved.some((place) => isWithinPath(path, place.path));
  return [...new Set(stepTargets(check, step))]
    .filter(isMissing)
    .map((path) => ({ reason: "missingElement", stepId: step.id, path }));
}

/** `:id`가 있는 페이지에서는 URL만으로 대상을 확인할 수 없다. */
function dynamicPathProblems(
  { scenario }: Check,
  { step, page }: StepPage,
): ScenarioProblem[] {
  if (!DYNAMIC_SEGMENT.test(page.path)) return [];
  const problems: ScenarioProblem[] = [];
  if (step.id === scenario.startStepId) {
    problems.push({ reason: "dynamicStartPath", stepId: step.id });
  }
  const acts = scenario.connections.some(
    (line) => line.from === step.id && line.actions.length > 0,
  );
  if (acts && !step.expectations.some((item) => item.type !== "path")) {
    problems.push({ reason: "dynamicPageNeedsExpectation", stepId: step.id });
  }
  return problems;
}

function stepProblems(check: Check, step: Step): ScenarioProblem[] {
  const incomplete = step.expectations.flatMap((item, index) =>
    "target" in item && item.target === null
      ? [{ reason: "expectationIncomplete" as const, stepId: step.id, index }]
      : [],
  );
  const { pageId } = step;
  const page = check.project.pages.find((item) => item.id === pageId);
  if (!page) {
    return [...incomplete, { reason: "missingPage", stepId: step.id, pageId }];
  }
  const expansion = expandSpec(
    check.workspace,
    pageHost(page, check.project.id),
  );
  const context = { step, page, expansion };
  return [
    ...incomplete,
    ...expansion.unresolved.map((place) => ({
      reason: "unresolvedPlace" as const,
      stepId: step.id,
      pageId,
      place,
    })),
    ...targetProblems(check, context),
    ...dynamicPathProblems(check, context),
  ];
}

function scenarioProblems(check: Check): RunProblem[] {
  const { scenario } = check;
  const order = new Set(executionOrder(scenario));
  const problems: ScenarioProblem[] = [
    ...findConnectionViolations(scenario),
    ...(order.size === 0 ? [{ reason: "noStart" as const }] : []),
    ...scenario.steps
      .filter((step) => order.size > 0 && !order.has(step.id))
      .map((step) => ({ reason: "unconnected" as const, stepId: step.id })),
    ...scenario.connections.flatMap((line) => connectionProblems(check, line)),
    ...scenario.steps.flatMap((step) => stepProblems(check, step)),
  ];
  return problems.map((problem) => ({ ...problem, scenarioId: scenario.id }));
}

/** 로그인 준비는 검수하려는 시나리오의 권한으로 실행한다. */
function loginProblems(check: Check): RunProblem[] {
  const { project, scenario } = check;
  if (!scenario.startLoggedIn) return [];
  const problem = (item: ScenarioProblem) => [
    { ...item, scenarioId: scenario.id },
  ];
  const role = project.roles.find((item) => item.id === scenario.roleId);
  const loginId = role?.loginScenarioId;
  if (!loginId) return problem({ reason: "noLoginScenario" });
  const login = project.scenarios.find((item) => item.id === loginId);
  if (!login) {
    return problem({
      reason: "missingLoginScenario",
      loginScenarioId: loginId,
    });
  }
  return scenarioProblems({ ...check, scenario: login });
}

/** 재생과 검수를 막는 문제. 비어 있으면 시작할 수 있다. */
export function findRunProblems(
  workspace: WorkspaceContents,
  { projectId, scenarioId }: { projectId: Id; scenarioId: Id },
): RunProblem[] {
  const project = findProject(workspace, projectId);
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  if (!(project && scenario)) {
    return [{ reason: "missingScenario", scenarioId }];
  }
  const { roleId } = scenario;
  const hasRole = project.roles.some((role) => role.id === roleId);
  const check = { workspace, project, scenario, hasRole };
  const missingRole: RunProblem[] =
    roleId && !hasRole ? [{ reason: "missingRole", roleId, scenarioId }] : [];
  return [...missingRole, ...scenarioProblems(check), ...loginProblems(check)];
}
