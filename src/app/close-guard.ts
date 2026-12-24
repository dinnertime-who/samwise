import { getCurrentWindow } from "@tauri-apps/api/window";
import { errorLine, leaveDocument, showAlert } from "../entities/workspace";

/** 창을 닫기 전에 저장을 끝낸다. 닫지 않기로 하면 창을 남긴다. */
export function guardClose(): void {
  getCurrentWindow()
    .onCloseRequested(async (event) => {
      // 입력칸에 치던 값은 초점이 나가야 문서에 들어간다.
      (document.activeElement as HTMLElement | null)?.blur();
      if (!(await leaveDocument("close"))) event.preventDefault();
    })
    .catch((error) => showAlert(errorLine(error)));
}
