/** 끝난 검수를 한 줄로 적는 말. */
import type {
  ActionFailureReason,
  RunResult,
} from "../../../shared/inspection/index.ts";

function reasonText(reason: ActionFailureReason): string {
  switch (reason.kind) {
    case "unreachable":
      return "페이지를 열지 못했습니다";
    case "pathNotReached":
      return "그 주소에 도착하지 못했습니다";
    case "expectationFailed":
      return "기대 결과가 다릅니다";
    case "alreadySatisfied":
      return "행동하기 전에 이미 기대 결과가 맞았습니다";
    case "targetNotFound":
      return "행동할 대상을 찾지 못했습니다";
    case "notActionable":
      return "대상이 가려졌거나 꺼져 있습니다";
    case "actionFailed":
      return "행동을 실행하지 못했습니다";
    case "notPasswordInput":
      return "비밀번호를 넣을 곳이 비밀번호 입력창이 아닙니다";
    case "otherOrigin":
      return `확인하지 않은 주소로 이동했습니다(${reason.url})`;
    case "newTab":
      return "새 탭이 열렸습니다";
    case "dialog":
      return "확인 창이 떴습니다";
    case "pageChanged":
      return "값을 읽는 동안 페이지가 계속 바뀌었습니다";
  }
}

export interface ResultLine {
  passed: boolean;
  detail: string;
}

export function resultLine(result: RunResult): ResultLine {
  const { failure, pages, uncheckedCount } = result;
  const passed = result.verdict === "passed";
  if (passed) {
    const detail = uncheckedCount ? `검사 안 함 ${uncheckedCount}개` : "";
    return { passed, detail };
  }
  if (failure) {
    const { at } = failure;
    const stepId = at.type === "page" ? at.stepId : at.toStepId;
    const where = failure.login
      ? "로그인 준비"
      : pages.find((page) => page.stepId === stepId)?.pageName;
    const reason = reasonText(failure.reason);
    return { passed, detail: where ? `${where}: ${reason}` : reason };
  }
  const count = pages.reduce(
    (sum, page) => sum + (page.screen?.failures.length ?? 0),
    0,
  );
  return { passed, detail: `설계와 다른 곳 ${count}개` };
}

/** 받은 크기와 전체 크기. 1MB는 1,048,576바이트다. */
export function sizeText(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
