/* 동작 실패, 찾지 못한 요소, 검사하지 않은 이유를 사람이 읽는 글로 적는다. */
import type {
  ActionFailure,
  ActionFailureReason,
  DesignElement,
  DisplayAction,
  DisplayExpectation,
  ScreenFailure,
  Unchecked,
} from "../../../shared/inspection";
import type { ElementPath, FillValue } from "../../../shared/ui-spec";

type Missing = Pick<
  Extract<ScreenFailure, { kind: "elementNotFound" }>,
  "reason" | "count"
>;

const KIND: Record<DesignElement["type"], string> = {
  Button: "버튼",
  Input: "입력창",
  Text: "텍스트",
  Container: "컨테이너",
};

function missingOne(element: DesignElement): string {
  if (element.selector) return "선택자에 맞는 요소가 없습니다.";
  if (element.type === "Input") {
    return `라벨이 '${element.label}'인 입력창이 없습니다.`;
  }
  if (element.type === "Container") return "컨테이너를 찾지 못했습니다.";
  const particle = element.type === "Button" ? "이" : "가";
  return `글자가 '${element.text}'인 ${KIND[element.type]}${particle} 없습니다.`;
}

function several(element: DesignElement, count: number): string {
  if (element.selector) return `선택자에 맞는 요소가 ${count}개입니다.`;
  if (element.type === "Input") {
    return `같은 라벨의 입력창이 ${count}개입니다.`;
  }
  if (element.type === "Container") return `같은 요소가 ${count}개입니다.`;
  const particle = element.type === "Button" ? "이" : "가";
  return `같은 글자의 ${KIND[element.type]}${particle} ${count}개입니다.`;
}

export function notFoundText(
  element: DesignElement | undefined,
  { reason, count }: Missing,
): string {
  if (reason === "noMethod") {
    return "글자로 찾을 수 없는 요소입니다. 선택자를 지정해 주세요.";
  }
  if (!element) {
    return count > 1
      ? `맞는 요소가 ${count}개입니다.`
      : "맞는 요소가 없습니다.";
  }
  return reason === "multiple" ? several(element, count) : missingOne(element);
}

const UNCHECKED: Record<Unchecked["reason"], string> = {
  noWayToFind: "선택자가 없어 찾지 않았습니다.",
  insideExcluded: "'비교 제외' 안에 있습니다.",
  insideDynamicList: "'변하는 목록' 안에 있습니다.",
};

export const uncheckedText = (reason: Unchecked["reason"]) => UNCHECKED[reason];

/** 노드에 적는 짧은 이유 */
const SHORT: Record<ActionFailureReason["kind"], string> = {
  unreachable: "페이지를 열지 못함",
  pathNotReached: "주소에 도착하지 못함",
  expectationFailed: "기대 결과가 다름",
  alreadySatisfied: "기대 결과가 미리 맞음",
  targetNotFound: "대상을 찾지 못함",
  notActionable: "누를 수 없음",
  actionFailed: "행동하지 못함",
  notPasswordInput: "비밀번호 칸이 아님",
  otherOrigin: "다른 주소로 이동함",
  newTab: "새 탭이 열림",
  dialog: "확인 창이 뜸",
  pageChanged: "페이지가 계속 바뀜",
};

export const shortReason = (reason: ActionFailureReason) => SHORT[reason.kind];

export interface ReasonContext {
  /** 도착하려던 URL 경로 */
  path: string;
  /** 행동 대상의 이름 */
  targetName(path: ElementPath): string;
  /** 행동 대상의 설계 요소. 로그인 준비의 대상은 없다 */
  element(path: ElementPath): DesignElement | undefined;
}

function actionFailureText(
  reason: ActionFailureReason,
  { path, targetName, element }: ReasonContext,
): string {
  switch (reason.kind) {
    case "unreachable":
      return "페이지를 열지 못했습니다. 검수할 사이트가 켜져 있는지 확인해 주세요.";
    case "pathNotReached":
      return `'${path}'에 도착하지 못했습니다. 아래의 실제 주소와 화면을 확인해 주세요.`;
    case "expectationFailed":
      return "주소에는 도착했지만 기대 결과가 다릅니다.";
    case "alreadySatisfied":
      return "마지막 행동을 하기 전에 기대 결과가 이미 모두 맞습니다. 도착해야 보이는 것을 기대 결과에 더해 주세요.";
    case "targetNotFound":
      return `'${targetName(reason.path)}' 대상을 찾지 못했습니다. ${notFoundText(element(reason.path), reason)}`;
    case "notActionable":
      return `'${targetName(reason.path)}' 요소가 가려졌거나 꺼져 있어 누르거나 입력할 수 없습니다.`;
    case "actionFailed":
      return `'${targetName(reason.path)}' 요소를 누르거나 입력하지 못했습니다.`;
    case "notPasswordInput":
      return `'${targetName(reason.path)}' 요소가 비밀번호 입력창이 아니어서 비밀번호를 넣지 않았습니다.`;
    case "otherOrigin":
      return `확인받지 않은 주소로 이동했습니다. (${reason.url})`;
    case "newTab":
      return "새 탭이 열렸습니다. 새 탭은 검수하지 않습니다.";
    case "dialog":
      return "브라우저 확인 창이 떴습니다. 확인 창이 뜨는 동작은 검수하지 않습니다.";
    case "pageChanged":
      return "값을 읽는 동안 페이지가 계속 바뀌었습니다. 화면이 멈춘 뒤에 다시 검수해 주세요.";
  }
}

/**
 * 동작 실패의 이유 문장. 대상의 이름과 도착하려던 경로는 실패에 담긴 행동과 기대 결과에서
 * 찾는다. `elements`는 행동한 페이지의 설계 요소이고 로그인 준비면 비어 있다.
 */
export function failureText(
  { reason, actions, expectations }: ActionFailure,
  elements: readonly DesignElement[] = [],
): string {
  const [first] = expectations;
  return actionFailureText(reason, {
    path: first?.type === "path" ? first.path : "",
    targetName: (path) =>
      actions.find((item) => item.target.path === path)?.target.name ?? path,
    element: (path) => elements.find((item) => item.path === path),
  });
}

const FILL: Record<Exclude<FillValue["type"], "text">, string> = {
  accountName: "계정 아이디",
  accountPassword: "계정 비밀번호",
};

export function actionLine(action: DisplayAction): string {
  if (action.type === "click") return `${action.target.name} 누름`;
  const { value } = action;
  const filled = value.type === "text" ? `'${value.text}'` : FILL[value.type];
  return `${action.target.name}에 ${filled} 입력`;
}

export function expectationText(item: DisplayExpectation): string {
  if (item.type === "path") return `주소가 ${item.path}`;
  if (item.type === "visible") return `${item.target.name} 보임`;
  return `${item.target.name}에 '${item.text}' 보임`;
}
