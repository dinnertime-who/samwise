import React from "react";
import ReactDOM from "react-dom/client";
import {
  errorLine,
  openLastWorkspace,
  showAlert,
  watchChanges,
  watchOpenRequests,
} from "../entities/workspace";
import { DEBUG } from "../shared/lib/debug";
import { loadHomeFolder } from "../shared/lib/display-path";
import App from "./app";
import { guardClose } from "./close-guard";
import { trackInputMode } from "./input-mode";
import { bindInspection } from "./inspection-host";
import { bindUndoKeys } from "./undo-keys";
import "./styles/index.css";

async function start() {
  // 개발 서버를 브라우저에서 열면 Tauri 가 없어 부품 화면만 쓸 수 있다.
  if ("__TAURI_INTERNALS__" in window) {
    watchChanges();
    watchOpenRequests();
    guardClose();
    bindInspection().catch((error) => showAlert(errorLine(error)));
    bindUndoKeys();
    trackInputMode();
    if (DEBUG) (await import("./debug-hooks")).exposeDebugHooks();
    await loadHomeFolder().catch(() => {});
    openLastWorkspace();
  }
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

start();
