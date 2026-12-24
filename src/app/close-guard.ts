import { getCurrentWindow } from "@tauri-apps/api/window";
import { inspectingNow, inspectionNow } from "../entities/inspection";
import {
  errorLine,
  leaveDocument,
  showAlert,
  trySave,
} from "../entities/workspace";
import { answerQuit, cancelInspection, onQuitRequested } from "../shared/api";
import { askStopInspection } from "./close-inspection";

/** 입력칸에 치던 값은 초점이 나가야 문서에 들어간다. */
function commitTyping(): void {
  (document.activeElement as HTMLElement | null)?.blur();
}

const report = (error: unknown) => showAlert(errorLine(error));

let closing = false;

/** 검수를 취소할지 묻고 저장을 끝낸다. 거짓이면 닫지 않는다. */
async function mayClose(): Promise<boolean> {
  const stop = inspectingNow(inspectionNow());
  if (stop && !(await askStopInspection())) return false;
  if (!(await leaveDocument("close"))) return false;
  // 저장까지 끝난 뒤에 취소한다. 닫지 않기로 하면 검수는 이어진다.
  if (stop) await cancelInspection();
  return true;
}

/**
 * 앱이 꺼지기 전에 저장을 끝낸다. 창 닫기에서 닫지 않기로 하면 창을 남긴다. 종료 요청에는
 * 저장이 되면 바로 끝낸다고 답하고, 검수 중이거나 저장이 안 되면 거둔 뒤 창 닫기에서
 * 사용자에게 묻는다.
 */
export function guardClose(): void {
  getCurrentWindow()
    .onCloseRequested(async (event) => {
      // 묻는 중에 또 닫으려 하면 앞의 물음을 그대로 둔다.
      if (closing) {
        event.preventDefault();
        return;
      }
      closing = true;
      const focused = document.activeElement as HTMLElement | null;
      commitTyping();
      try {
        if (!(await mayClose())) {
          event.preventDefault();
          // 물음 창이 사라진 뒤에 돌려준다.
          setTimeout(() => focused?.focus());
        }
      } finally {
        closing = false;
      }
    })
    .catch(report);
  onQuitRequested(() => {
    if (inspectingNow(inspectionNow())) {
      answerQuit(false).catch(report);
      return;
    }
    commitTyping();
    trySave().then(answerQuit).catch(report);
  }).catch(report);
}
