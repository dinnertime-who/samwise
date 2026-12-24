/** 그래프의 노드와 연결선에 적는 글. */
import { expectationText } from "../../../shared/inspection/index.ts";
import type { Action, ElementPath, Expectation } from "../../../shared/ui-spec";

/** 대상 요소의 이름. 고르지 않았거나 없으면 그렇게 적는다. */
export type NameOf = (path: ElementPath | null) => string;

export const actionIsFilled = (action: Action) =>
  action.target !== null && (action.type === "click" || action.value !== null);

export function actionSummary(actions: Action[], nameOf: NameOf): string {
  if (actions.length === 0 || !actions.every(actionIsFilled)) {
    return "행동 필요";
  }
  const [action] = actions;
  if (actions.length > 1 || !action) return `행동 ${actions.length}개`;
  return `${nameOf(action.target)} ${action.type === "click" ? "누름" : "입력"}`;
}

export function expectationLine(item: Expectation, nameOf: NameOf): string {
  if (item.type === "path") return expectationText(item);
  // 무엇이 빠졌는지는 노드의 경고가 알린다.
  if (item.target === null) {
    return item.type === "visible" ? "요소 보임" : "글자 보임";
  }
  const target = { name: nameOf(item.target) };
  return expectationText({ ...item, target });
}
