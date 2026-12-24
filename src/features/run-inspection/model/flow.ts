/**
 * 화면에만 있는 것: 시작을 보내는 중인지, 사용자가 닫은 창, 고칠 곳으로 가 달라는 요청.
 * 검수의 상태는 `entities/inspection`이 갖는다.
 */
import { createStore } from "zustand/vanilla";
import { subscribeInspection } from "../../../entities/inspection";
import { errorLine, showAlert, trySave } from "../../../entities/workspace";
import {
  cancelInspection,
  confirmInspection,
  startInspection,
} from "../../../shared/api";
import type { ElementPath, Id } from "../../../shared/ui-spec";

export interface Target {
  projectId: Id;
  scenarioId: Id;
}

/** 시나리오 화면에서 보여줄 자리. 'address'는 시나리오 설정의 검수 주소다. */
export type FixSpot = { type: "step" | "connection"; id: Id } | "address";

/**
 * 고칠 곳. 페이지 편집이거나 시나리오 화면의 자리다. `path`가 있으면 그 요소를 골라 선택자
 * 칸에 초점을 둔다.
 */
export type FixRequest =
  { pageId: Id; path?: ElementPath } | { scenarioId: Id; spot: FixSpot };

export const flowStore = createStore<{
  starting: boolean;
  saveFailed: Target | null;
  /** 창을 닫은 시작의 `attempt` */
  closed: Id | null;
  fix: FixRequest | null;
}>()(() => ({ starting: false, saveFailed: null, closed: null, fix: null }));

/** 창을 닫으면 초점을 돌려줄 버튼 */
let opener: HTMLElement | null = null;

const report = (error: unknown) => showAlert(errorLine(error));

/** 저장을 끝낸 뒤 시작한다. 저장하지 못하면 시작하지 않는다. */
export async function start(target: Target): Promise<void> {
  if (flowStore.getState().starting) return;
  flowStore.setState({ starting: true, saveFailed: null });
  // 상태가 바뀌었으면 Rust가 받은 것이다. 답은 계획을 만든 뒤에야 온다.
  let stop = () => {};
  const sent = () => {
    stop();
    flowStore.setState({ starting: false });
  };
  try {
    if (!(await trySave())) {
      flowStore.setState({ saveFailed: target });
      return;
    }
    stop = subscribeInspection(sent);
    await startInspection(target.projectId, target.scenarioId);
  } catch (error) {
    report(error);
  } finally {
    sent();
  }
}

/** 시작 버튼을 눌렀다. 입력칸에 치던 값은 초점이 나가야 문서에 들어간다. */
export function startFrom(button: HTMLElement, target: Target): void {
  (document.activeElement as HTMLElement | null)?.blur();
  button.focus();
  opener = button;
  void start(target);
}

export function cancel(): void {
  cancelInspection().catch(report);
}

export function confirm(attempt: Id): void {
  confirmInspection(attempt).catch(report);
}

/** 창이 사라진 뒤에도 초점이 `body`에 남지 않게 한다. */
function restoreFocus(): void {
  setTimeout(() => {
    if (document.activeElement === document.body && opener?.isConnected) {
      opener.focus();
    }
  });
}

export function close(attempt: Id): void {
  flowStore.setState({ closed: attempt });
  restoreFocus();
}

export function closeSaveFailure(): void {
  flowStore.setState({ saveFailed: null });
  restoreFocus();
}

/** 막힌 것을 풀었다. 그 시작에 대해 한 번만 이어 간다. */
export function resume(attempt: Id, target: Target): void {
  if (flowStore.getState().closed === attempt) return;
  close(attempt);
  void start(target);
}

export function requestFix(fix: FixRequest): void {
  flowStore.setState({ fix });
}

export function takeFix(fix: FixRequest): void {
  if (flowStore.getState().fix === fix) flowStore.setState({ fix: null });
}
