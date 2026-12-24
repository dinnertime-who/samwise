import React from "react";
import ReactDOM from "react-dom/client";
import { openLastWorkspace, watchChanges } from "../entities/workspace";
import { DEBUG } from "../shared/lib/debug";
import { loadHomeFolder } from "../shared/lib/display-path";
import App from "./app";
import { guardClose } from "./close-guard";
import { bindUndoKeys } from "./undo-keys";
import "./styles/index.css";

async function start() {
  // 개발 서버를 브라우저에서 열면 Tauri 가 없어 부품 화면만 쓸 수 있다.
  if ("__TAURI_INTERNALS__" in window) {
    watchChanges();
    guardClose();
    bindUndoKeys();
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
