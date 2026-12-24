/* 행동과 기대 결과를 한 줄로 적는 글. 확인 창, 결과, 시나리오 그래프가 함께 쓴다. */
import type { FillValue } from "../ui-spec/index.ts";
import type { DisplayAction, DisplayExpectation } from "./plan.ts";

const FILL: Record<Exclude<FillValue["type"], "text">, string> = {
  accountName: "계정 아이디",
  accountPassword: "계정 비밀번호",
};

export function actionText(action: DisplayAction): string {
  if (action.type === "click") return `${action.target.name} 누름`;
  const { value } = action;
  const filled = value.type === "text" ? `'${value.text}'` : FILL[value.type];
  return `${action.target.name}에 ${filled} 입력`;
}

/** 대상은 이름만 본다. */
export type NamedExpectation =
  | { type: "path"; path: string }
  | { type: "visible"; target: Pick<DisplayTarget, "name"> }
  | { type: "text"; target: Pick<DisplayTarget, "name">; text: string };

type DisplayTarget = Extract<DisplayExpectation, { type: "visible" }>["target"];

export function expectationText(item: NamedExpectation): string {
  if (item.type === "path") return `주소가 ${item.path}`;
  if (item.type === "visible") return `${item.target.name} 보임`;
  return `${item.target.name}에 '${item.text}' 보임`;
}
