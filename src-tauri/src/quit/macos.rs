use std::ffi::CStr;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

use objc2::MainThreadMarker;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{ffi, sel};
use objc2_app_kit::{NSApplication, NSApplicationTerminateReply};
use tauri::{AppHandle, Emitter};

const REQUESTED: &str = "quit-requested";

static APP: OnceLock<AppHandle> = OnceLock::new();
/// 화면이 `quit-requested`를 듣기 시작했는지. 그 전에는 물을 곳이 없어 바로 끝낸다.
pub(super) static WATCHED: AtomicBool = AtomicBool::new(false);
/// 종료를 미뤄 두고 답을 기다리는 중.
static PENDING: AtomicBool = AtomicBool::new(false);

extern "C-unwind" fn should_terminate(
    _delegate: &AnyObject,
    _command: Sel,
    _sender: &NSApplication,
) -> NSApplicationTerminateReply {
    let asked = WATCHED.load(Ordering::SeqCst)
        && APP.get().is_some_and(|app| app.emit(REQUESTED, ()).is_ok());
    if !asked {
        return NSApplicationTerminateReply::TerminateNow;
    }
    PENDING.store(true, Ordering::SeqCst);
    NSApplicationTerminateReply::TerminateLater
}

/// 미뤄 둔 종료에 답한다. 미룬 것이 없으면 아무것도 하지 않는다. 메인 스레드에서 부른다.
pub(super) fn reply(quit: bool) {
    let Some(main_thread) = MainThreadMarker::new() else {
        return;
    };
    if PENDING.swap(false, Ordering::SeqCst) {
        NSApplication::sharedApplication(main_thread).replyToApplicationShouldTerminate(quit);
    }
}

/// 앱 대리자가 정해진 뒤에 메인 스레드에서 부른다.
pub fn install(app: &AppHandle) -> Result<(), &'static str> {
    const TYPES: &CStr = c"Q@:@";
    let main_thread = MainThreadMarker::new().ok_or("메인 스레드가 아닙니다")?;
    let delegate = NSApplication::sharedApplication(main_thread)
        .delegate()
        .ok_or("앱 대리자가 없습니다")?;
    let delegate: &AnyObject = delegate.as_ref();
    let class: *const AnyClass = delegate.class();
    let _ = APP.set(app.clone());
    let method: extern "C-unwind" fn(
        &AnyObject,
        Sel,
        &NSApplication,
    ) -> NSApplicationTerminateReply = should_terminate;
    // SAFETY: 함수의 인자와 결과가 `TYPES`와 같고, objc 런타임은 그 모양으로 부른다.
    let added = unsafe {
        let implementation: Imp = std::mem::transmute(method);
        ffi::class_addMethod(
            class.cast_mut(),
            sel!(applicationShouldTerminate:),
            implementation,
            TYPES.as_ptr(),
        )
    };
    if added.as_bool() {
        Ok(())
    } else {
        Err("앱 대리자가 이미 종료 요청을 받습니다")
    }
}
