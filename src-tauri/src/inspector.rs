//! 검수기(Node 사이드카)의 시작과 종료를 맡는다.

#[cfg(debug_assertions)]
pub mod dev;
mod process;
#[cfg(any(debug_assertions, test))]
mod results;
