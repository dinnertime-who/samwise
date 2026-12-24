/*
 * 검수 중의 그래프와 글. 지난 단계는 판정하지 않는다. 판정은 끝난 결과에만 있다.
 */
import type { DisplayStep, Progress } from "../../../shared/inspection";
import type { GraphNode, NodeState } from "./graph-layout.ts";

/** 지금 하는 일 */
function doing({ phase, waitingFor = "" }: Progress): string {
  switch (phase) {
    case "opening":
      return "페이지 여는 중";
    case "expecting":
      return `${waitingFor} 기다리는 중`;
    case "settling":
      return "글꼴과 이미지 기다리는 중";
    case "comparing":
      return "설계와 비교하는 중";
    case "acting":
      return `${waitingFor} 누르거나 입력하는 중`;
  }
}

/** `now`까지 기다린 초를 붙인다. */
function doingFor(progress: Progress, now: number): string {
  const seconds = Math.max(0, Math.floor((now - progress.since) / 1000));
  return `${doing(progress)} ${seconds}초`;
}

/** 로그인 준비의 `stepId`는 로그인 시나리오의 것이라 이 시나리오의 단계와 맞추지 않는다. */
function currentIndex(
  steps: readonly DisplayStep[],
  progress: Progress | null,
): number {
  if (!progress || progress.login) return -1;
  return steps.findIndex((step) => step.stepId === progress.stepId);
}

export function progressNodes(
  steps: readonly DisplayStep[],
  progress: Progress | null,
  now: number,
): GraphNode[] {
  const current = currentIndex(steps, progress);
  return steps.map((step, index) => {
    let state: NodeState = "waiting";
    let note = "남음";
    if (index < current) {
      state = "done";
      note = "지남";
    } else if (index === current && progress) {
      state = "running";
      note = doingFor(progress, now);
    }
    return { stepId: step.stepId, name: step.pageName, state, note };
  });
}

/** 로그인 준비를 하는 동안 그래프 위에 적는 말. 아니면 null */
export function loginProgressText(
  progress: Progress | null,
  now: number,
): string | null {
  return progress?.login ? `로그인 준비 중: ${doingFor(progress, now)}` : null;
}

/** 화면 읽기 프로그램에 알리는 말. 단계가 바뀔 때만 달라진다. */
export function progressAnnouncement(
  steps: readonly DisplayStep[],
  progress: Progress | null,
): string {
  if (progress?.login) return "로그인 준비 중";
  const current = currentIndex(steps, progress);
  const step = steps[current];
  if (!step) return "검수 중";
  return `${steps.length}단계 중 ${current + 1}단계 ${step.pageName} 검수 중`;
}
