//! 앱 메뉴. Tauri의 기본 메뉴에서 '종료'만 바꾼다.
//!
//! 기본 '종료'는 `terminate:`라서 창 닫기 요청 없이 앱이 꺼진다. ⌘Q도 창 닫기를 거쳐야 화면이
//! 저장을 끝낼 수 있다.

use tauri::menu::{Menu, MenuItem, MenuItemKind};
use tauri::{AppHandle, Manager};

const QUIT: &str = "quit";

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::default(app)?;
    if let Some(MenuItemKind::Submenu(first)) = menu.items()?.first() {
        // 첫 하위 메뉴의 마지막 항목이 기본 '종료'다.
        let last = first.items()?.len().checked_sub(1);
        if let Some(position) = last {
            first.remove_at(position)?;
        }
        let title = format!("Quit {}", app.package_info().name);
        first.append(&MenuItem::with_id(app, QUIT, title, true, Some("Cmd+Q"))?)?;
    }
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id() != QUIT {
            return;
        }
        match app.get_webview_window("main") {
            Some(window) => {
                if let Err(error) = window.close() {
                    eprintln!("{error}");
                }
            }
            None => app.exit(0),
        }
    });
    Ok(())
}
