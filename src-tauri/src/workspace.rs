//! 워크스페이스 폴더를 열고 만들고, 프로젝트와 최근 목록을 다룬다.

pub mod app_files;
mod app_state;
pub mod commands;
mod deletion;
#[cfg(test)]
mod deletion_tests;
mod folder_check;
mod folder_start;
mod open;
mod open_request;
mod projects;
#[cfg(test)]
mod tests;
