//! 검수기(Node 사이드카)를 켜고 끄고, 검수 한 번을 진행하고, 결과를 보관하고, Chromium을 받는다.
//!
//! 화면이 부르는 명령이 없어 개발용 명령과 테스트만 이 기능을 쓴다. 그래서 배포용 빌드에는
//! 넣지 않는다.

#[cfg(any(debug_assertions, test))]
mod browser;
#[cfg(debug_assertions)]
pub mod dev;
#[cfg(any(debug_assertions, test))]
mod process;
#[cfg(any(debug_assertions, test))]
mod results;
#[cfg(any(debug_assertions, test))]
mod run;
#[cfg(test)]
mod tests;
