import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/**
 * ⌘Q, Dock의 '종료', 로그아웃이 앱을 끝내려 할 때 부른다. 앱은 `answerQuit`이 올 때까지
 * 남는다. macOS에만 온다.
 */
export async function onQuitRequested(handle: () => void): Promise<void> {
  await listen("quit-requested", handle);
  await invoke("watch_quit");
}

/** 거짓이면 종료를 거두고, 창 닫기 요청이 뒤따른다. */
export function answerQuit(quit: boolean): Promise<void> {
  return invoke("answer_quit", { quit });
}
