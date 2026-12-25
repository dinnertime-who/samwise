//! 워크스페이스 폴더를 열고 만들고, 최근 목록을 기억한다.

mod app_state;
pub mod commands;
mod folder_check;
mod folder_start;
mod id;
mod manifest;
mod open;
mod open_request;
#[cfg(test)]
mod tests;
