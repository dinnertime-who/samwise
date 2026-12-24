/** 시나리오 문서를 바꾸는 일. 받은 문서는 고치지 않고 새 문서를 돌려준다. */
import {
  type Action,
  type ConnectionRejection,
  checkConnection,
  createConnection,
  createStep,
  type Expectation,
  type Id,
  type Position,
  type RoleDocument,
  type ScenarioDocument,
  type Step,
} from "../../../shared/ui-spec";

type Scenario = ScenarioDocument;

export type Connected =
  | { ok: true; document: Scenario; connectionId: Id }
  | { ok: false; rejection: ConnectionRejection };

/** 첫 단계가 시작 단계다. */
export function addStep(
  scenario: Scenario,
  pageId: Id,
  position: Position,
): { document: Scenario; stepId: Id } {
  const step = createStep(pageId, position);
  const started = scenario.steps.some(
    (item) => item.id === scenario.startStepId,
  );
  return {
    stepId: step.id,
    document: {
      ...scenario,
      startStepId: started ? scenario.startStepId : step.id,
      steps: [...scenario.steps, step],
    },
  };
}

/**
 * 단계와 이어진 연결을 함께 지운다. 시작 단계를 지우면 그 다음 단계가 시작이 되고, 다음이
 * 없으면 들어오는 연결이 없는 첫 단계가 시작이 된다.
 */
export function removeStep(scenario: Scenario, stepId: Id): Scenario {
  const steps = scenario.steps.filter((step) => step.id !== stepId);
  const connections = scenario.connections.filter(
    (line) => line.from !== stepId && line.to !== stepId,
  );
  let { startStepId } = scenario;
  if (startStepId === stepId) {
    const next = scenario.connections.find((line) => line.from === stepId)?.to;
    const free = (step: Step) =>
      !connections.some((line) => line.to === step.id);
    startStepId =
      (steps.find((step) => step.id === next) ?? steps.find(free))?.id ?? null;
  }
  return { ...scenario, startStepId, steps, connections };
}

/** 들어오는 연결이 있는 단계는 시작이 될 수 없다. 그러면 null. */
export function setStart(scenario: Scenario, stepId: Id): Scenario | null {
  if (scenario.connections.some((line) => line.to === stepId)) return null;
  return { ...scenario, startStepId: stepId };
}

export function connect(scenario: Scenario, from: Id, to: Id): Connected {
  const rejection = checkConnection(scenario, from, to);
  if (rejection) return { ok: false, rejection };
  const line = createConnection(from, to);
  return {
    ok: true,
    connectionId: line.id,
    document: { ...scenario, connections: [...scenario.connections, line] },
  };
}

/** 연결의 도착 단계를 바꾼다. 행동은 그대로다. */
export function retarget(
  scenario: Scenario,
  connectionId: Id,
  to: Id,
): Connected {
  const line = scenario.connections.find((item) => item.id === connectionId);
  if (!line) return { ok: false, rejection: { reason: "unknownStep" } };
  if (line.to === to) return { ok: true, connectionId, document: scenario };
  const without = removeConnection(scenario, connectionId);
  const rejection = checkConnection(without, line.from, to);
  if (rejection) return { ok: false, rejection };
  return {
    ok: true,
    connectionId,
    document: {
      ...scenario,
      connections: scenario.connections.map((item) =>
        item === line ? { ...item, to } : item,
      ),
    },
  };
}

export function removeConnection(
  scenario: Scenario,
  connectionId: Id,
): Scenario {
  return {
    ...scenario,
    connections: scenario.connections.filter(
      (line) => line.id !== connectionId,
    ),
  };
}

export function moveStep(
  scenario: Scenario,
  stepId: Id,
  to: Position,
): Scenario {
  const position = { x: Math.round(to.x), y: Math.round(to.y) };
  return {
    ...scenario,
    steps: scenario.steps.map((step) =>
      step.id === stepId ? { ...step, position } : step,
    ),
  };
}

export function setActions(
  scenario: Scenario,
  connectionId: Id,
  actions: Action[],
): Scenario {
  return {
    ...scenario,
    connections: scenario.connections.map((line) =>
      line.id === connectionId ? { ...line, actions } : line,
    ),
  };
}

export function setExpectations(
  scenario: Scenario,
  stepId: Id,
  expectations: Expectation[],
): Scenario {
  return {
    ...scenario,
    steps: scenario.steps.map((step) =>
      step.id === stepId ? { ...step, expectations } : step,
    ),
  };
}

export const newAction = (type: Action["type"]): Action =>
  type === "click"
    ? { type, target: null }
    : { type, target: null, value: null };

export function replaceAt<T>(items: T[], index: number, item: T): T[] {
  return items.map((old, at) => (at === index ? item : old));
}

/** 한 칸 위(-1)나 아래(1)로 옮긴다. 옮길 수 없으면 그대로다. */
export function moveItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  const item = items[index];
  const other = items[to];
  if (item === undefined || other === undefined) return items;
  const moved = [...items];
  moved[index] = other;
  moved[to] = item;
  return moved;
}

/**
 * 권한을 바꾼다. 로그인 시나리오가 없는 권한이면 '로그인한 상태로 시작'을 끈다. 계정 값을
 * 쓰는 행동은 남겨 두고, 권한이 없으면 문제로 알린다.
 */
export function setRole(
  scenario: Scenario,
  role: RoleDocument | null,
): Scenario {
  const { roleId: _, ...rest } = scenario;
  return {
    ...rest,
    ...(role && { roleId: role.id }),
    startLoggedIn: scenario.startLoggedIn && Boolean(role?.loginScenarioId),
  };
}

/** `url`이 없으면 프로젝트 주소를 쓴다. */
export function setScenarioUrl(
  scenario: Scenario,
  url: string | undefined,
): Scenario {
  const { inspectionUrl: _, ...rest } = scenario;
  return url === undefined ? rest : { ...rest, inspectionUrl: url };
}
