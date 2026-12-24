//! 앱에 들어오는 종료 요청(⌘Q, Dock의 '종료', 로그아웃)을 화면이 저장을 끝낼 때까지 미룬다.
//!
//! 셋 다 AppKit의 `terminate:`라서 창 닫기 요청도 `RunEvent::ExitRequested`도 없이 앱이 꺼진다.
//! Tauri의 앱 대리자에는 `applicationShouldTerminate:`가 없어 직접 붙인다. `NSTerminateLater`로
//! 답하면 `answer_quit`이 올 때까지 앱이 남고, 로그아웃은 그 답에 따라 이어지거나 멈춘다.

pub mod commands;

#[cfg(target_os = "macos")]
mod macos;

#[cfg(target_os = "macos")]
pub use macos::install;
