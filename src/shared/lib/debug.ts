/** 개발 서버와 `tauri build --debug`에서 참이다. */
export const DEBUG =
  import.meta.env.DEV || import.meta.env.TAURI_ENV_DEBUG === "true";
