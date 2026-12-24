/**
 * 재생의 상태는 지금까지 한 행동의 수 하나다. 지금 단계, 그 페이지에 채워진 값, 다음에 누를 곳,
 * 끝났는지는 모두 그 수에서 계산한다. 재생을 막는 문제가 없는 시나리오를 받는다.
 */
import {
  type Action,
  type ElementPath,
  executionOrder,
  type FillValue,
  type Id,
  type ScenarioDocument,
} from "../../../shared/ui-spec/index.ts";

/** 계정 비밀번호 자리에 채우는 글자. 실제 비밀번호는 읽지 않는다. */
export const MASKED_PASSWORD = "••••••••";

export interface Playback {
  /** 실행 순서의 단계 */
  steps: { id: Id; pageId: Id }[];
  /** 실행 순서의 행동. `step`은 그 행동을 하는 단계의 차례다. */
  actions: { step: number; action: Action }[];
}

export function playbackOf(scenario: ScenarioDocument): Playback {
  const steps = executionOrder(scenario).flatMap((id) => {
    const step = scenario.steps.find((item) => item.id === id);
    return step ? [{ id, pageId: step.pageId }] : [];
  });
  const actions = steps
    .slice(0, -1)
    .flatMap((step, index) =>
      (
        scenario.connections.find((line) => line.from === step.id)?.actions ??
        []
      ).map((action) => ({ step: index, action })),
    );
  return { steps, actions };
}

export interface Frame {
  /** 범위 안으로 맞춘 행동의 수 */
  count: number;
  total: number;
  /** 지금 단계의 차례. 0부터다 */
  step: number;
  /** 지금 페이지의 입력창에 채운 값 */
  filled: Record<ElementPath, FillValue>;
  /** 다음에 할 행동. 끝났으면 null */
  next: Action | null;
  /** 할 행동이 있었고 모두 했다. */
  done: boolean;
}

export function frameAt({ steps, actions }: Playback, wanted: number): Frame {
  const total = actions.length;
  const count = Math.max(0, Math.min(wanted, total));
  const next = actions[count];
  const step = next ? next.step : Math.max(0, steps.length - 1);
  const filled: Frame["filled"] = {};
  for (const { step: at, action } of actions.slice(0, count)) {
    if (at === step && action.type === "fill") {
      if (action.target !== null && action.value !== null) {
        filled[action.target] = action.value;
      }
    }
  }
  return {
    count,
    total,
    step,
    filled,
    next: next?.action ?? null,
    done: total > 0 && count === total,
  };
}

export function fillText(value: FillValue, accountName: string): string {
  if (value.type === "text") return value.text;
  return value.type === "accountName" ? accountName : MASKED_PASSWORD;
}

/** 다음에 할 일. 예: '로그인 카드 / 이메일에 계정 아이디 입력' */
export function actionLabel(
  action: Action,
  nameOf: (path: ElementPath | null) => string,
): string {
  const name = nameOf(action.target);
  if (action.type === "click") return `${name} 누르기`;
  const { value } = action;
  if (value?.type === "accountName") return `${name}에 계정 아이디 입력`;
  if (value?.type === "accountPassword") return `${name}에 계정 비밀번호 입력`;
  return `${name}에 '${value?.text ?? ""}' 입력`;
}
