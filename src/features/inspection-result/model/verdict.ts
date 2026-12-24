/* 전체 판정, 노드에 적는 말, 페이지를 비교하지 못한 까닭 */
import type {
  ActionFailure,
  PageResult,
  RunResult,
} from "../../../shared/inspection";
import type { Id } from "../../../shared/ui-spec";
import type { GraphNode } from "./graph-layout.ts";
import { shortReason } from "./reasons.ts";
import { screenDifferences } from "./screen.ts";

export interface VerdictSummary {
  state: "passed" | "failed" | "canceled";
  label: "통과" | "실패" | "취소함";
  /** 판정 옆에 함께 적는 것 */
  note: string | null;
}

const uncheckedNote = (count: number) =>
  count > 0 ? `검사 안 함 ${count}` : null;

export function verdictSummary(result: RunResult): VerdictSummary {
  if (result.verdict === null) {
    return { state: "canceled", label: "취소함", note: null };
  }
  if (result.verdict === "passed") {
    const note = uncheckedNote(result.uncheckedCount);
    return { state: "passed", label: "통과", note };
  }
  const note = result.failure?.login ? "로그인 준비 실패" : null;
  return { state: "failed", label: "실패", note };
}

/** 동작 실패가 난 페이지. 연결선의 실패면 도착하려던 페이지다. 로그인 준비의 실패면 null */
export function failedStepId({ failure }: RunResult): Id | null {
  if (!failure || failure.login) return null;
  return failure.at.type === "page" ? failure.at.stepId : failure.at.toStepId;
}

/** 고른 단계에서 보여줄 동작 실패. 로그인 준비의 실패는 모든 단계에서 보여준다. */
export function failureAt(result: RunResult, stepId: Id): ActionFailure | null {
  const { failure } = result;
  if (!failure) return null;
  return failure.login || failedStepId(result) === stepId ? failure : null;
}

/** 비교하지 못한 페이지의 이유 */
export function unknownText({ failure }: RunResult): string {
  if (failure?.login) {
    return "로그인 준비가 실패해 이 페이지를 검수하지 못했습니다.";
  }
  if (failure) {
    return "앞에서 검수가 멈춰 이 페이지에 도착하지 못했습니다.";
  }
  return "검수를 취소해 이 페이지를 비교하지 않았습니다.";
}

function failedNote(result: RunResult, page: PageResult): string {
  if (!page.screen) {
    return result.failure ? shortReason(result.failure.reason) : "실패";
  }
  const { count } = screenDifferences(page.screen);
  return count > 0 ? `요소 ${count}개가 다름` : "화면이 안정되지 않음";
}

function node(result: RunResult, page: PageResult): GraphNode {
  const base = { stepId: page.stepId, name: page.pageName };
  if (page.verdict === "passed") {
    return { ...base, state: "passed", note: "통과" };
  }
  if (page.verdict === "failed") {
    return { ...base, state: "failed", note: failedNote(result, page) };
  }
  return { ...base, state: "unknown", note: "확인 못 함" };
}

export function graphNodes(result: RunResult): GraphNode[] {
  return result.pages.map((page) => node(result, page));
}

/** 실패한 연결선이 들어가는 단계 */
export function failedInto({ failure }: RunResult): Id | null {
  if (!failure || failure.login || failure.at.type !== "connection") {
    return null;
  }
  return failure.at.toStepId;
}
