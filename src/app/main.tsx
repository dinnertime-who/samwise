import React from "react";
import ReactDOM from "react-dom/client";
import { openLastWorkspace, watchOpenRequests } from "../entities/workspace";
import { DEBUG } from "../shared/lib/debug";
import { loadHomeFolder } from "../shared/lib/display-path";
import App from "./app";
import { trackInputMode } from "./input-mode";
import "./styles/index.css";

async function start() {
  // 개발 서버를 브라우저에서 열면 Tauri가 없다.
  if ("__TAURI_INTERNALS__" in window) {
    watchOpenRequests();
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
