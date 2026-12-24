//! 폴더에 일이 생기면 잠잠해진 뒤 한 번 알린다. 무엇이 바뀌었는지는 `SpecStore::poll_changes`가 본다.

use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::thread;
use std::time::{Duration, Instant};

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};

use crate::error::{AppError, Result};

const QUIET: Duration = Duration::from_millis(200);
const LONGEST_WAIT: Duration = Duration::from_secs(1);
/// 폴더 자체를 옮기면 알림이 오지 않을 수 있어 있는지 직접 본다.
const ROOT_CHECK: Duration = Duration::from_secs(1);

/// 버리면 지켜보기가 끝난다.
pub struct FolderWatcher {
    _watcher: RecommendedWatcher,
}

pub fn watch_folder(root: &Path, on_change: impl Fn() + Send + 'static) -> Result<FolderWatcher> {
    let failed = |error: notify::Error| AppError::read_failed(root, error);
    let (sender, receiver) = channel();
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<Event>| {
        // 놓친 알림이 있다는 오류도 다시 읽을 이유다.
        if event.as_ref().map_or(true, is_relevant) {
            // 받는 쪽이 끝났으면 버려도 된다.
            let _ = sender.send(());
        }
    })
    .map_err(failed)?;
    watcher
        .watch(root, RecursiveMode::Recursive)
        .map_err(failed)?;
    let root: PathBuf = root.to_path_buf();
    thread::spawn(move || forward(&receiver, &root, on_change));
    Ok(FolderWatcher { _watcher: watcher })
}

fn is_relevant(event: &Event) -> bool {
    let in_git = |path: &PathBuf| path.components().any(|part| part.as_os_str() == ".git");
    !matches!(event.kind, EventKind::Access(_))
        && (event.paths.is_empty() || !event.paths.iter().all(in_git))
}

fn forward(receiver: &Receiver<()>, root: &Path, on_change: impl Fn()) {
    let mut existed = true;
    loop {
        match receiver.recv_timeout(ROOT_CHECK) {
            Ok(()) => {
                let started = Instant::now();
                while started.elapsed() < LONGEST_WAIT && receiver.recv_timeout(QUIET).is_ok() {}
                on_change();
            }
            Err(RecvTimeoutError::Timeout) => {
                if root.is_dir() != existed {
                    on_change();
                }
            }
            Err(RecvTimeoutError::Disconnected) => return,
        }
        existed = root.is_dir();
    }
}
