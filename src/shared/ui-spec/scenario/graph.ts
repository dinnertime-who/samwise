import type { ScenarioDocument } from "../format/documents.ts";
import type { Id } from "../format/primitives.ts";

export type ConnectionRejection =
  | { reason: "unknownStep" }
  | { reason: "intoStart" }
  | { reason: "outgoingExists" }
  | { reason: "incomingExists" }
  | { reason: "cycle" };

export type ConnectionViolation =
  | { reason: "duplicateStepId"; stepId: Id }
  | { reason: "unknownStep"; connectionId: Id }
  | { reason: "intoStart"; connectionId: Id }
  | { reason: "multipleOutgoing"; stepId: Id }
  | { reason: "multipleIncoming"; stepId: Id }
  | { reason: "cycle"; stepIds: Id[] };

/** from에서 연결을 따라 닿는 모든 단계. from도 담는다. */
function reachable(scenario: ScenarioDocument, from: Id): Set<Id> {
  const seen = new Set([from]);
  for (const stepId of seen) {
    for (const connection of scenario.connections) {
      if (connection.from === stepId) seen.add(connection.to);
    }
  }
  return seen;
}

/** 선을 이을 수 없으면 이유를, 이을 수 있으면 null을 돌려준다. */
export function checkConnection(
  scenario: ScenarioDocument,
  from: Id,
  to: Id,
): ConnectionRejection | null {
  const ids = new Set(scenario.steps.map((step) => step.id));
  const rules: [ConnectionRejection["reason"], () => boolean][] = [
    ["unknownStep", () => !(ids.has(from) && ids.has(to))],
    ["intoStart", () => to === scenario.startStepId],
    [
      "outgoingExists",
      () => scenario.connections.some((line) => line.from === from),
    ],
    [
      "incomingExists",
      () => scenario.connections.some((line) => line.to === to),
    ],
    ["cycle", () => reachable(scenario, to).has(from)],
  ];
  const broken = rules.find(([, isBroken]) => isBroken());
  return broken ? { reason: broken[0] } : null;
}

/** 시작 단계에서 연결을 따라간 순서. 갈라지면 먼저 적힌 연결을 따른다. */
export function executionOrder(scenario: ScenarioDocument): Id[] {
  const ids = new Set(scenario.steps.map((step) => step.id));
  const order = new Set<Id>();
  let current: Id | undefined = scenario.startStepId ?? undefined;
  while (current !== undefined && ids.has(current) && !order.has(current)) {
    order.add(current);
    const stepId: Id = current;
    current = scenario.connections.find((line) => line.from === stepId)?.to;
  }
  return [...order];
}

function repeated(values: Id[]): Id[] {
  return [
    ...new Set(
      values.filter((value, index) => values.indexOf(value) !== index),
    ),
  ];
}

function findCycles(scenario: ScenarioDocument): ConnectionViolation[] {
  const seen = new Set<Id>();
  const cycles: ConnectionViolation[] = [];
  for (const line of scenario.connections) {
    if (seen.has(line.from)) continue;
    const after = reachable(scenario, line.to);
    if (!after.has(line.from)) continue;
    const stepIds = [...after].filter((id) =>
      reachable(scenario, id).has(line.from),
    );
    for (const id of stepIds) seen.add(id);
    cycles.push({ reason: "cycle", stepIds });
  }
  return cycles;
}

/** 받거나 직접 고친 파일이 연결 규칙에 어긋난 곳 */
export function findConnectionViolations(
  scenario: ScenarioDocument,
): ConnectionViolation[] {
  const { steps, connections, startStepId } = scenario;
  const ids = new Set(steps.map((step) => step.id));
  return [
    ...repeated(steps.map((step) => step.id)).map((stepId) => ({
      reason: "duplicateStepId" as const,
      stepId,
    })),
    ...connections
      .filter((line) => !(ids.has(line.from) && ids.has(line.to)))
      .map((line) => ({
        reason: "unknownStep" as const,
        connectionId: line.id,
      })),
    ...connections
      .filter((line) => line.to === startStepId)
      .map((line) => ({ reason: "intoStart" as const, connectionId: line.id })),
    ...repeated(connections.map((line) => line.from)).map((stepId) => ({
      reason: "multipleOutgoing" as const,
      stepId,
    })),
    ...repeated(connections.map((line) => line.to)).map((stepId) => ({
      reason: "multipleIncoming" as const,
      stepId,
    })),
    ...findCycles(scenario),
  ];
}
