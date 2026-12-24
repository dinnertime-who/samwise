/* 시나리오의 단계를 차례로 지난다. */
import type { FailureAt } from "../../../src/shared/inspection/index.ts";
import type { FlowStep } from "../plan.ts";
import {
  checkStep,
  INTERVAL,
  joinPath,
  perform,
  shownExpectations,
} from "./page-step.ts";
import { compareScreen } from "./screen-step.ts";
import type { Position, Session } from "./session.ts";
import { Stop } from "./stop.ts";

export function positionAt(
  step: FlowStep,
  login: boolean,
  from: FlowStep | null,
): Position {
  const at: FailureAt = from?.next
    ? {
        type: "connection",
        connectionId: from.next.connectionId,
        fromStepId: from.stepId,
        toStepId: step.stepId,
      }
    : { type: "page", stepId: step.stepId };
  return {
    login,
    at,
    step,
    actions: from?.display.actions ?? [],
    met: [],
  };
}

function waitingFor(step: FlowStep, met: boolean[]): string {
  const index = met.indexOf(false);
  const expectation = step.display.expectations[index - 1];
  if (!expectation) return `주소 ${step.path}`;
  if (expectation.type === "path") return `주소 ${expectation.path}`;
  return expectation.type === "visible"
    ? `'${expectation.target.name}' 보이기`
    : `'${expectation.target.name}'에 '${expectation.text}'`;
}

/** 단계의 기대 결과가 모두 맞을 때까지 기다린다. */
async function arrive(session: Session, step: FlowStep): Promise<void> {
  const { job, timings, reporter, watch } = session;
  const deadline = performance.now() + timings.expectMs;
  let waiting = "";
  while (true) {
    watch.check();
    const met = await checkStep(session, job.url, step);
    watch.check();
    session.position.met = met;
    if (met.every(Boolean)) return;
    // 경로에 도착한 뒤의 실패는 연결선이 아니라 도착한 페이지의 것이다.
    if (met[0]) session.position.at = { type: "page", stepId: step.stepId };
    if (performance.now() >= deadline) {
      throw new Stop({
        kind: met[0] ? "expectationFailed" : "pathNotReached",
      });
    }
    const next = waitingFor(step, met);
    if (next !== waiting) {
      waiting = next;
      reporter.report({
        stepId: step.stepId,
        login: session.position.login,
        phase: "expecting",
        waitingFor: next,
      });
    }
    await session.sleep(INTERVAL);
  }
}

async function open(session: Session, step: FlowStep): Promise<void> {
  const { page, job, timings, reporter, watch } = session;
  const url = joinPath(job.url, step.path);
  reporter.report({
    stepId: step.stepId,
    login: session.position.login,
    phase: "opening",
    waitingFor: url,
  });
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: timings.expectMs,
    });
  } catch {
    watch.check();
    throw new Stop({ kind: "unreachable" });
  }
}

async function leave(
  session: Session,
  step: FlowStep,
  to: FlowStep,
): Promise<void> {
  const { job, options, timings, reporter, watch } = session;
  const actions = step.next?.actions ?? [];
  const login = session.position.login;
  session.position = positionAt(to, login, step);
  for (const [index, action] of actions.entries()) {
    watch.check();
    // 마지막 행동 전에 이미 맞으면 행동이 무엇을 했는지 알 수 없다.
    if (index === actions.length - 1) {
      const met = await checkStep(session, job.url, to);
      session.position.met = met;
      if (met.every(Boolean)) throw new Stop({ kind: "alreadySatisfied" });
    }
    const target = step.display.actions[index]?.target.name;
    reporter.report({
      stepId: step.stepId,
      login,
      phase: "acting",
      waitingFor: `'${target}'`,
    });
    await perform(session, {
      step,
      action,
      accountName: job.accountName,
      password: options.password,
      passwordOrigin: new URL(job.url).origin,
      timeoutMs: timings.expectMs,
    });
  }
}

/** 시작 페이지를 열고 마지막 단계까지 간다. 로그인 준비는 화면을 비교하지 않는다. */
export async function walk(
  session: Session,
  steps: FlowStep[],
  login: boolean,
): Promise<void> {
  const [start] = steps;
  if (!start) return;
  session.position = positionAt(start, login, null);
  await open(session, start);
  for (const [index, step] of steps.entries()) {
    await arrive(session, step);
    session.position.at = { type: "page", stepId: step.stepId };
    session.position.actions = [];
    const result = session.pages[index];
    if (!login && result) {
      const screen = await compareScreen(session, step, index);
      result.screen = screen;
      result.expectations = shownExpectations(step);
      result.verdict = screen.failures.length > 0 ? "failed" : "passed";
    }
    const to = steps[index + 1];
    if (to) await leave(session, step, to);
  }
}
