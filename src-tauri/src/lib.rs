#[cfg(all(debug_assertions, target_os = "macos"))]
mod dev_driver;
mod error;
mod inspector;
mod spec_files;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(debug_assertions)]
            inspector::dev::run_from_args(app.handle());
            #[cfg(all(debug_assertions, target_os = "macos"))]
            dev_driver::run_from_args(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
