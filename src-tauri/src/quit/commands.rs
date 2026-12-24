use tauri::{AppHandle, Manager};

/// 화면이 `quit-requested`를 듣기 시작하면 부른다.
#[tauri::command]
pub fn watch_quit() {
    #[cfg(target_os = "macos")]
    super::macos::WATCHED.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// `quit`이 거짓이면 종료를 거두고, 창을 닫아 남은 저장을 사용자에게 묻는다.
#[tauri::command]
pub fn answer_quit(app: AppHandle, quit: bool) {
    #[cfg(target_os = "macos")]
    super::macos::reply(quit);
    if !quit
        && let Some(window) = app.get_webview_window("main")
        && let Err(error) = window.close()
    {
        eprintln!("{error}");
    }
}
