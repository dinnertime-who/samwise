#[cfg(all(debug_assertions, target_os = "macos"))]
mod dev_driver;
mod error;
mod webview;
mod workspace;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(webview::navigation_guard())
        // 파일을 두 번 눌러 켜면 `setup`보다 먼저 요청이 올 수 있다.
        .manage(workspace::commands::OpenRequests::default())
        .setup(|app| {
            // Windows와 Linux는 두 번 누른 파일을 실행 인자로 넘긴다.
            let files = std::env::args_os().skip(1).map(Into::into);
            workspace::commands::request_open(app.handle(), files);
            workspace::commands::manage(app.handle())?;
            #[cfg(all(debug_assertions, target_os = "macos"))]
            dev_driver::run_from_args(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            workspace::commands::choose_folder,
            workspace::commands::default_workspace_parent,
            workspace::commands::check_folder,
            workspace::commands::take_open_request,
            workspace::commands::create_workspace,
            workspace::commands::create_workspace_here,
            workspace::commands::open_workspace,
            workspace::commands::load_app_state,
            workspace::commands::forget_recent_workspace,
            workspace::commands::relocate_recent_workspace,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                let files = urls.iter().filter_map(|url| url.to_file_path().ok());
                workspace::commands::request_open(_app, files);
            }
        });
}
