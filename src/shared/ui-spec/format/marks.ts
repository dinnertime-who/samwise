import type { ElementMark } from "./documents.ts";
import type { BaseElementType } from "./elements.ts";

const ALLOWED_MARKS: Record<BaseElementType, readonly ElementMark[]> = {
  Container: ["dynamicList", "excluded"],
  Text: ["dynamicText", "excluded"],
  Button: ["dynamicText", "excluded"],
  Input: ["dynamicText", "excluded"],
};

/** 요소 종류마다 고를 수 있는 표시. 표시가 없으면 그대로 비교한다. */
export function allowedMarks(type: BaseElementType): readonly ElementMark[] {
  return ALLOWED_MARKS[type];
}
