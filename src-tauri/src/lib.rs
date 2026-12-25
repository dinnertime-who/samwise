mod app_data;
mod cleanup;
#[cfg(all(debug_assertions, target_os = "macos"))]
mod dev_driver;
mod error;
mod inspector;
mod quit;
mod run_approval;
mod secrets;
mod spec_files;
mod webview;
mod workspace;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(webview::navigation_guard())
        .register_asynchronous_uri_scheme_protocol(
            spec_files::FILE_SCHEME,
            workspace::commands::serve_app_file,
        )
        // 파일을 두 번 눌러 켜면 `setup`보다 먼저 요청이 올 수 있다.
        .manage(workspace::commands::OpenRequests::default())
        .setup(|app| {
            // Windows와 Linux는 두 번 누른 파일을 실행 인자로 넘긴다.
            let files = std::env::args_os().skip(1).map(Into::into);
            workspace::commands::request_open(app.handle(), files);
            workspace::commands::manage(app.handle())?;
            #[cfg(target_os = "macos")]
            // 붙이지 못해도 앱은 켠다. 그때는 창 닫기만 저장을 기다린다.
            if let Err(error) = quit::install(app.handle()) {
                eprintln!("{error}");
            }
            secrets::manage(app.handle());
            inspector::manage(app.handle())?;
            workspace::commands::resume_cleanup(app.handle(), None);
            #[cfg(all(debug_assertions, target_os = "macos"))]
            dev_driver::run_from_args(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            spec_files::commands::read_spec,
            spec_files::commands::save_spec,
            spec_files::commands::move_component,
            spec_files::commands::reveal_spec,
            spec_files::commands::list_fonts,
            workspace::commands::choose_folder,
            workspace::commands::default_workspace_parent,
            workspace::commands::check_folder,
            workspace::commands::take_open_request,
            workspace::commands::create_workspace,
            workspace::commands::create_workspace_here,
            workspace::commands::open_workspace,
            workspace::commands::reload_workspace,
            workspace::commands::close_workspace,
            workspace::commands::create_project,
            workspace::commands::reset_project_id,
            workspace::commands::trash_project,
            workspace::commands::reveal_workspace,
            workspace::commands::load_app_state,
            workspace::commands::update_app_state,
            workspace::commands::forget_recent_workspace,
            workspace::commands::relocate_recent_workspace,
            workspace::commands::remember_project,
            quit::commands::watch_quit,
            quit::commands::answer_quit,
            workspace::commands::trash_spec,
            workspace::commands::deletion_preview,
            secrets::commands::register_password,
            secrets::commands::remove_password,
            secrets::commands::password_status,
            inspector::commands::start_inspection,
            inspector::commands::confirm_inspection,
            inspector::commands::cancel_inspection,
            inspector::commands::inspection_state,
            inspector::commands::list_inspection_results,
            inspector::commands::read_inspection_result,
            inspector::commands::read_canceled_inspection_result,
            inspector::commands::chromium_state,
            inspector::commands::download_chromium,
            inspector::commands::cancel_chromium_download,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| match event {
            tauri::RunEvent::Exit => inspector::shutdown(app),
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Opened { urls } => {
                let files = urls.iter().filter_map(|url| url.to_file_path().ok());
                workspace::commands::request_open(app, files);
            }
            _ => {}
        });
}
