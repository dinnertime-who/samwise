//! 실제 앱 화면(WebKit)을 바깥에서 조작하고 확인하는 개발용 실행기.
//!
//! macOS의 WebKit 화면에는 표준 자동화 도구가 없다. `--dev-driver`로 앱을 켜면 표준 입력에서
//! 명령을 한 줄에 JSON 하나씩 받고, 결과를 표준 출력에 같은 순서로 한 줄씩 적는다.
//! 부르는 쪽은 `scripts/app-driver.mjs`다. 배포용 빌드에는 들어가지 않는다.

use std::io::BufRead;
use std::sync::mpsc::{Sender, channel};

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{AnyThread, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSApplication, NSBitmapImageFileType, NSBitmapImageRep, NSEvent, NSEventModifierFlags,
    NSEventType, NSImage, NSScreen,
};
use objc2_core_graphics::{CGEvent, CGEventField, CGEventFlags, CGScrollEventUnit};
use objc2_foundation::{NSDictionary, NSError, NSPoint, NSString};
use objc2_web_kit::{WKContentWorld, WKWebView};
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::{AppHandle, LogicalSize, Manager};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum Command {
    /// 비동기 함수의 본문으로 실행하고 `return`한 값을 돌려준다.
    Evaluate { script: String },
    /// 화면을 PNG로 저장한다.
    Snapshot { path: String },
    /// 창의 닫기 단추를 누른다.
    CloseWindow,
    /// 창 크기를 바꾼다(논리 픽셀).
    Resize { width: f64, height: f64 },
    /// 창에 진짜 키 입력을 보낸다.
    #[serde(rename_all = "camelCase")]
    Key {
        key_code: u16,
        characters: String,
        #[serde(default)]
        modifiers: Vec<Modifier>,
    },
    /// 앱을 맨 앞으로 가져오고 입력기를 바꾼다. 쓰던 입력기의 id를 돌려준다.
    #[serde(rename_all = "camelCase")]
    InputSource { id: String },
    /// 키 하나를 키 번호로 누른다. 글자는 지금 켜진 입력기가 정하므로 한글 조합을 거친다.
    #[serde(rename_all = "camelCase")]
    RawKey {
        key_code: u16,
        #[serde(default)]
        modifiers: Vec<Modifier>,
    },
    /// 창에 진짜 마우스 입력을 하나 보낸다. 좌표는 화면(웹뷰)의 CSS px다.
    #[serde(rename_all = "camelCase")]
    Mouse {
        action: MouseAction,
        x: f64,
        y: f64,
        /// 두 번 클릭의 두 번째 누르기와 떼기는 2다.
        click_count: isize,
    },
    /// 트랙패드의 두 손가락 밀기 한 번. 값은 px이고, 내용이 따라가는 방향이 양수다.
    Scroll { x: f64, y: f64, dx: i32, dy: i32 },
    /// 트랙패드의 두 손가락 벌리기(양수)나 오므리기(음수). `amounts`를 이어서 보낸다.
    Pinch { x: f64, y: f64, amounts: Vec<f64> },
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
enum MouseAction {
    Down,
    Drag,
    Up,
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
enum Modifier {
    Command,
    Shift,
    Option,
    Control,
}

type Reply = Result<Value, String>;

pub fn run_from_args(app: &AppHandle) {
    if !std::env::args().any(|arg| arg == "--dev-driver") {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            let reply = match execute(&app, &line) {
                Ok(value) => json!({ "ok": value }),
                Err(message) => json!({ "error": message }),
            };
            println!("{reply}");
        }
        app.exit(0);
    });
}

fn execute(app: &AppHandle, line: &str) -> Reply {
    let command = serde_json::from_str(line).map_err(|error| error.to_string())?;
    let window = app.get_webview_window("main").ok_or("창이 없습니다")?;
    if let Command::Resize { width, height } = command {
        let size = LogicalSize::new(width, height);
        window.set_size(size).map_err(|error| error.to_string())?;
        return Ok(Value::Null);
    }
    let (sender, receiver) = channel();
    let sent = window.with_webview(move |webview| {
        // SAFETY: macOS에서 inner()는 창이 살아 있는 동안 유효한 WKWebView다.
        let webview: &WKWebView = unsafe { &*webview.inner().cast() };
        match command {
            Command::Evaluate { script } => evaluate(webview, &script, sender),
            Command::Snapshot { path } => snapshot(webview, path, sender),
            Command::CloseWindow => {
                let _ = sender.send(close_window(webview));
            }
            // 창 크기는 웹뷰 없이 위에서 바꿨다.
            Command::Resize { .. } => {}
            Command::Key {
                key_code,
                characters,
                modifiers,
            } => {
                let _ = sender.send(press_key(webview, key_code, &characters, &modifiers));
            }
            Command::InputSource { id } => {
                let _ = sender.send(input_source::select(webview.mtm(), &id));
            }
            Command::RawKey {
                key_code,
                modifiers,
            } => {
                let _ = sender.send(press_raw_key(webview.mtm(), key_code, &modifiers));
            }
            Command::Mouse {
                action,
                x,
                y,
                click_count,
            } => {
                let _ = sender.send(mouse(webview, action, NSPoint::new(x, y), click_count));
            }
            Command::Scroll { x, y, dx, dy } => {
                let _ = sender.send(scroll(webview, NSPoint::new(x, y), dx, dy));
            }
            Command::Pinch { x, y, amounts } => {
                let _ = sender.send(pinch(webview, NSPoint::new(x, y), &amounts));
            }
        }
    });
    sent.map_err(|error| error.to_string())?;
    receiver.recv().map_err(|error| error.to_string())?
}

fn evaluate(webview: &WKWebView, script: &str, sender: Sender<Reply>) {
    let body = format!("return JSON.stringify(await (async () => {{ {script}\n}})() ?? null)");
    let done = RcBlock::new(move |value: *mut AnyObject, error: *mut NSError| {
        // SAFETY: WebKit은 끝난 뒤 두 값 중 하나를 준다. 값은 위에서 문자열로 바꿨다.
        let reply = match unsafe { (value.as_ref(), error.as_ref()) } {
            (_, Some(error)) => Err(describe(error)),
            (Some(value), None) => value
                .downcast_ref::<NSString>()
                .ok_or_else(|| "문자열이 아닌 결과".to_owned())
                .and_then(|text| {
                    serde_json::from_str(&text.to_string()).map_err(|error| error.to_string())
                }),
            (None, None) => Ok(Value::Null),
        };
        let _ = sender.send(reply);
    });
    let main_thread = MainThreadMarker::new().expect("with_webview는 메인 스레드에서 부른다");
    // SAFETY: 메인 스레드이고 인자를 넘기지 않는다.
    unsafe {
        webview.callAsyncJavaScript_arguments_inFrame_inContentWorld_completionHandler(
            &NSString::from_str(&body),
            None,
            None,
            &WKContentWorld::pageWorld(main_thread),
            Some(&done),
        );
    }
}

/// 자바스크립트 오류의 내용은 `userInfo`에만 있다.
fn describe(error: &NSError) -> String {
    let message = error
        .userInfo()
        .objectForKey(&NSString::from_str("WKJavaScriptExceptionMessage"))
        .and_then(|value| value.downcast::<NSString>().ok());
    message
        .unwrap_or_else(|| error.localizedDescription())
        .to_string()
}

fn snapshot(webview: &WKWebView, path: String, sender: Sender<Reply>) {
    let done = RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
        // SAFETY: WebKit은 끝난 뒤 두 값 중 하나를 준다.
        let reply = match unsafe { (image.as_ref(), error.as_ref()) } {
            (Some(image), _) => write_png(image, &path).map(|()| Value::Null),
            (None, Some(error)) => Err(describe(error)),
            (None, None) => Err("이미지를 받지 못했습니다".to_owned()),
        };
        let _ = sender.send(reply);
    });
    // SAFETY: 메인 스레드에서 부른다.
    unsafe { webview.takeSnapshotWithConfiguration_completionHandler(None, &done) };
}

fn write_png(image: &NSImage, path: &str) -> Result<(), String> {
    let tiff = image
        .TIFFRepresentation()
        .ok_or("이미지를 읽지 못했습니다")?;
    let bitmap = NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &tiff)
        .ok_or("이미지를 읽지 못했습니다")?;
    // SAFETY: 빈 속성을 넘긴다.
    let png: Option<Retained<_>> = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    };
    let png = png.ok_or("PNG로 바꾸지 못했습니다")?;
    std::fs::write(path, png.to_vec()).map_err(|error| error.to_string())
}

fn close_window(webview: &WKWebView) -> Reply {
    webview.window().ok_or("창이 없습니다")?.performClose(None);
    Ok(Value::Null)
}

fn press_key(
    webview: &WKWebView,
    key_code: u16,
    characters: &str,
    modifiers: &[Modifier],
) -> Reply {
    let window = webview.window().ok_or("창이 없습니다")?;
    let application = NSApplication::sharedApplication(webview.mtm());
    let characters = NSString::from_str(characters);
    let flags = modifiers
        .iter()
        .fold(NSEventModifierFlags::empty(), |flags, modifier| {
            flags
                | match modifier {
                    Modifier::Command => NSEventModifierFlags::Command,
                    Modifier::Shift => NSEventModifierFlags::Shift,
                    Modifier::Option => NSEventModifierFlags::Option,
                    Modifier::Control => NSEventModifierFlags::Control,
                }
        });
    for kind in [NSEventType::KeyDown, NSEventType::KeyUp] {
        let event = NSEvent::keyEventWithType_location_modifierFlags_timestamp_windowNumber_context_characters_charactersIgnoringModifiers_isARepeat_keyCode(
            kind, NSPoint::ZERO, flags, 0.0, window.windowNumber(), None, &characters, &characters, false, key_code,
        );
        let event = event.ok_or("키 입력을 만들지 못했습니다")?;
        // 뒤에서 켠 창은 키 창이 아니라 `sendEvent`가 ⌘ 조합을 메뉴에만 준다. 앞에 있는 창처럼
        // 화면에 먼저 준다.
        let command = modifiers.iter().any(|m| matches!(m, Modifier::Command));
        if !(command && window.performKeyEquivalent(&event)) {
            application.sendEvent(&event);
        }
    }
    Ok(Value::Null)
}

fn mouse(webview: &WKWebView, action: MouseAction, at: NSPoint, click_count: isize) -> Reply {
    let window = webview.window().ok_or("창이 없습니다")?;
    let kind = match action {
        MouseAction::Down => NSEventType::LeftMouseDown,
        MouseAction::Drag => NSEventType::LeftMouseDragged,
        MouseAction::Up => NSEventType::LeftMouseUp,
    };
    // WKWebView는 위에서 아래로 세는 좌표를 쓰므로 창 좌표로 바꾸는 일을 맡긴다.
    let location = webview.convertPoint_toView(at, None);
    let pressure = if matches!(action, MouseAction::Up) {
        0.0
    } else {
        1.0
    };
    let event = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
        kind, location, NSEventModifierFlags::empty(), 0.0, window.windowNumber(), None, 0, click_count, pressure,
    );
    let event = event.ok_or("마우스 입력을 만들지 못했습니다")?;
    window.sendEvent(&event);
    Ok(Value::Null)
}

/// 창이 없는 이벤트의 위치는 화면 좌표로 읽힌다. 웹뷰가 창 좌표로 읽어 `at`이 되게 놓는다.
fn native_event(webview: &WKWebView, event: &CGEvent, at: NSPoint) -> Option<Retained<NSEvent>> {
    let mut location = webview.convertPoint_toView(at, None);
    let screen = NSScreen::screens(webview.mtm()).firstObject()?;
    location.y = screen.frame().size.height - location.y;
    CGEvent::set_location(Some(event), location);
    NSEvent::eventWithCGEvent(event)
}

fn scroll(webview: &WKWebView, at: NSPoint, dx: i32, dy: i32) -> Reply {
    let event = CGEvent::new_scroll_wheel_event2(None, CGScrollEventUnit::Pixel, 2, dy, dx, 0)
        .and_then(|event| native_event(webview, &event, at))
        .ok_or("스크롤 입력을 만들지 못했습니다")?;
    webview.scrollWheel(&event);
    Ok(Value::Null)
}

fn pinch(webview: &WKWebView, at: NSPoint, amounts: &[f64]) -> Reply {
    // 공개된 만드는 방법이 없어, 트랙패드가 보내는 이벤트의 값을 직접 채운다.
    const TYPE: CGEventField = CGEventField(55);
    const KIND: CGEventField = CGEventField(110);
    const AMOUNT: CGEventField = CGEventField(113);
    const PHASE: CGEventField = CGEventField(132);
    const GESTURE: i64 = 29;
    const ZOOM: i64 = 8;
    const BEGAN: i64 = 1;
    const CHANGED: i64 = 2;
    const ENDED: i64 = 4;
    let steps = amounts.iter().map(|&amount| (CHANGED, amount));
    for (phase, amount) in [(BEGAN, 0.0)]
        .into_iter()
        .chain(steps)
        .chain([(ENDED, 0.0)])
    {
        let event = CGEvent::new(None).ok_or("벌리기 입력을 만들지 못했습니다")?;
        CGEvent::set_integer_value_field(Some(&event), TYPE, GESTURE);
        CGEvent::set_integer_value_field(Some(&event), KIND, ZOOM);
        CGEvent::set_integer_value_field(Some(&event), PHASE, phase);
        CGEvent::set_double_value_field(Some(&event), AMOUNT, amount);
        let event = native_event(webview, &event, at).ok_or("벌리기 입력을 만들지 못했습니다")?;
        webview.magnifyWithEvent(&event);
    }
    Ok(Value::Null)
}

fn press_raw_key(main_thread: MainThreadMarker, key_code: u16, modifiers: &[Modifier]) -> Reply {
    let application = NSApplication::sharedApplication(main_thread);
    let flags = modifiers
        .iter()
        .fold(CGEventFlags::empty(), |flags, modifier| {
            flags
                | match modifier {
                    Modifier::Command => CGEventFlags::MaskCommand,
                    Modifier::Shift => CGEventFlags::MaskShift,
                    Modifier::Option => CGEventFlags::MaskAlternate,
                    Modifier::Control => CGEventFlags::MaskControl,
                }
        });
    for down in [true, false] {
        let event = CGEvent::new_keyboard_event(None, key_code, down)
            .ok_or("키 입력을 만들지 못했습니다")?;
        CGEvent::set_flags(Some(&event), flags);
        let event = NSEvent::eventWithCGEvent(&event).ok_or("키 입력을 만들지 못했습니다")?;
        application.postEvent_atStart(&event, false);
    }
    Ok(Value::Null)
}

/// macOS의 입력기 고르기. Carbon의 Text Input Source Services를 쓴다.
mod input_source {
    use core_foundation::array::{CFArray, CFArrayRef};
    use core_foundation::base::{CFType, CFTypeRef, TCFType};
    use core_foundation::string::{CFString, CFStringRef};
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSApplication;
    use serde_json::json;

    use super::Reply;

    #[link(name = "Carbon", kind = "framework")]
    unsafe extern "C" {
        static kTISPropertyInputSourceID: CFStringRef;
        fn TISCopyCurrentKeyboardInputSource() -> CFTypeRef;
        fn TISCreateInputSourceList(properties: CFTypeRef, include_all: u8) -> CFArrayRef;
        fn TISGetInputSourceProperty(source: CFTypeRef, key: CFStringRef) -> CFTypeRef;
        fn TISSelectInputSource(source: CFTypeRef) -> i32;
    }

    fn id_of(source: &CFType) -> String {
        // SAFETY: 살아 있는 입력기이고, id는 언제나 문자열이다. 받은 값은 입력기가 갖는다.
        unsafe {
            let id = TISGetInputSourceProperty(source.as_CFTypeRef(), kTISPropertyInputSourceID);
            CFString::wrap_under_get_rule(id.cast()).to_string()
        }
    }

    pub fn select(main_thread: MainThreadMarker, id: &str) -> Reply {
        #[allow(deprecated)]
        NSApplication::sharedApplication(main_thread).activateIgnoringOtherApps(true);
        // SAFETY: Create와 Copy가 붙은 함수는 소유권을 넘긴다.
        let (current, sources) = unsafe {
            (
                CFType::wrap_under_create_rule(TISCopyCurrentKeyboardInputSource()),
                CFArray::<CFType>::wrap_under_create_rule(TISCreateInputSourceList(
                    std::ptr::null(),
                    0,
                )),
            )
        };
        let source = sources
            .iter()
            .find(|source| id_of(source) == id)
            .ok_or_else(|| format!("켜져 있지 않은 입력기: {id}"))?;
        // SAFETY: 목록에서 꺼낸 살아 있는 입력기다.
        match unsafe { TISSelectInputSource(source.as_CFTypeRef()) } {
            0 => Ok(json!(id_of(&current))),
            status => Err(format!("입력기를 바꾸지 못했습니다({status})")),
        }
    }
}
