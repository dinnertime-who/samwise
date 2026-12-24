import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  errorLine,
  leaveDocument,
  showAlert,
  trySave,
} from "../entities/workspace";
import { answerQuit, onQuitRequested } from "../shared/api";

/** 입력칸에 치던 값은 초점이 나가야 문서에 들어간다. */
function commitTyping(): void {
  (document.activeElement as HTMLElement | null)?.blur();
}

const report = (error: unknown) => showAlert(errorLine(error));

/**
 * 앱이 꺼지기 전에 저장을 끝낸다. 창 닫기에서 닫지 않기로 하면 창을 남긴다. 종료 요청에는
 * 저장이 되면 바로 끝낸다고 답하고, 안 되면 거둔 뒤 창 닫기에서 사용자에게 묻는다.
 */
export function guardClose(): void {
  getCurrentWindow()
    .onCloseRequested(async (event) => {
      commitTyping();
      if (!(await leaveDocument("close"))) event.preventDefault();
    })
    .catch(report);
  onQuitRequested(() => {
    commitTyping();
    trySave().then(answerQuit).catch(report);
  }).catch(report);
}
