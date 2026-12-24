//! 앱 화면의 출처와, 화면이 다른 곳으로 옮겨 가지 못하게 막는 것. CSP는 화면 이동을 막지 않는다.

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime, Url};

/// 앱 화면의 출처. 개발 모드의 화면은 `devUrl`에서 온다.
pub fn app_origin<R: Runtime>(app: &AppHandle<R>) -> String {
    match &app.config().build.dev_url {
        Some(url) if tauri::is_dev() => url.origin().ascii_serialization(),
        _ if cfg!(windows) => "http://tauri.localhost".to_owned(),
        _ => "tauri://localhost".to_owned(),
    }
}

fn may_navigate(url: &Url, origin: &str) -> bool {
    if url.scheme() == "about" {
        return true;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    let mut target = format!("{}://{host}", url.scheme());
    if let Some(port) = url.port() {
        target = format!("{target}:{port}");
    }
    target == origin
}

pub fn navigation_guard<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("navigation-guard")
        .on_navigation(|webview, url| may_navigate(url, &app_origin(webview.app_handle())))
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stays_on_the_app_origin() {
        let allowed = |url: &str| may_navigate(&Url::parse(url).unwrap(), "tauri://localhost");
        assert!(allowed("tauri://localhost/index.html"));
        assert!(allowed("about:blank"));
        assert!(!allowed("http://127.0.0.1:9/"));
        assert!(!allowed("https://localhost/"));
        assert!(!allowed("tauri://localhost:81/"));
        assert!(!allowed("data:text/html,x"));
        assert!(!allowed("samwise-file://localhost/fonts/a.ttf"));
    }
}
