import type { RunResult } from "../../../shared/inspection";
import type { ElementPath, Id } from "../../../shared/ui-spec";
import { failedStepId } from "./verdict.ts";

export interface ResultSelection {
  stepId: Id;
  /** 고른 요소. 없으면 두 이미지가 페이지 전체를 보여준다 */
  path: ElementPath | null;
}

/** 처음에는 멈춘 페이지, 없으면 첫 실패 페이지, 그것도 없으면 첫 페이지를 고른다. */
export function initialSelection(result: RunResult): ResultSelection {
  const stopped = failedStepId(result);
  const page =
    result.pages.find((item) => item.stepId === stopped) ??
    result.pages.find((item) => item.verdict === "failed") ??
    result.pages[0];
  return { stepId: page?.stepId ?? "", path: null };
}
