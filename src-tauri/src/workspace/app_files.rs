//! 앱 전용 주소 `samwise-file`의 요청에 답한다. 지금 연 워크스페이스의 `fonts/`에 있는 글꼴
//! 파일과 검수 결과의 이미지만 내준다. 경로의 첫 조각이 파일의 종류다.

use std::path::Path;

use percent_encoding::percent_decode_str;
use tauri::http::{Method, Response, StatusCode, header};

use crate::spec_files::{font_content_type, read_font};

/// `root`는 연 워크스페이스이고 없으면 아무것도 내주지 않는다. `path`는 퍼센트 인코딩을 풀지
/// 않은 요청 경로다. `origin`은 응답을 읽어도 되는 앱 화면의 출처다.
pub fn respond(
    root: Option<&Path>,
    image: &dyn Fn(&str) -> Option<Vec<u8>>,
    method: &Method,
    path: &str,
    origin: &str,
) -> Response<Vec<u8>> {
    let file = root
        .filter(|_| method == Method::GET)
        .and_then(|root| find(root, image, path));
    let mut response = Response::builder()
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        // 워크스페이스를 닫거나 바꾼 뒤에 웹뷰가 기억한 내용을 다시 쓰지 않게 한다.
        .header(header::CACHE_CONTROL, "no-store");
    let body = match file {
        Some((content_type, bytes)) => {
            response = response.header(header::CONTENT_TYPE, content_type);
            bytes
        }
        None => {
            response = response.status(StatusCode::NOT_FOUND);
            Vec::new()
        }
    };
    response.body(body).unwrap_or_else(|_| {
        let mut failed = Response::new(Vec::new());
        *failed.status_mut() = StatusCode::INTERNAL_SERVER_ERROR;
        failed
    })
}

fn find(
    root: &Path,
    image: &dyn Fn(&str) -> Option<Vec<u8>>,
    path: &str,
) -> Option<(&'static str, Vec<u8>)> {
    let path = path.strip_prefix('/')?;
    let (kind, name) = path.split_once('/')?;
    match kind {
        "fonts" => {
            // 한 번만 푼다. 푼 결과에 `/`가 있으면 `font_content_type`이 거절한다.
            let name = percent_decode_str(name).decode_utf8().ok()?;
            let content_type = font_content_type(&name)?;
            Some((content_type, read_font(root, &name).ok()?))
        }
        // 결과의 id와 이미지 이름은 영문과 숫자라 퍼센트 인코딩을 풀지 않는다.
        "results" | "canceled" => Some(("image/png", image(path)?)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::TempDir;

    use super::*;

    const ORIGIN: &str = "tauri://localhost";

    fn workspace() -> TempDir {
        let folder = TempDir::new().unwrap();
        fs::create_dir_all(folder.path().join("fonts/inner")).unwrap();
        for name in ["a b.woff2", "한글.ttf", "inner/c.ttf", ".h.ttf", "note.txt"] {
            fs::write(folder.path().join("fonts").join(name), name).unwrap();
        }
        fs::write(folder.path().join("outside.ttf"), "outside").unwrap();
        folder
    }

    fn get(root: Option<&Path>, path: &str) -> Response<Vec<u8>> {
        respond(root, &|_| None, &Method::GET, path, ORIGIN)
    }

    #[test]
    fn serves_a_font_with_its_headers() {
        let folder = workspace();
        let response = get(Some(folder.path()), "/fonts/a%20b.woff2");
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.body(), b"a b.woff2");
        let header = |name| response.headers()[name].to_str().unwrap();
        assert_eq!(header(header::CONTENT_TYPE), "font/woff2");
        assert_eq!(header(header::ACCESS_CONTROL_ALLOW_ORIGIN), ORIGIN);
        assert_eq!(header(header::X_CONTENT_TYPE_OPTIONS), "nosniff");
        let korean = get(Some(folder.path()), "/fonts/%ED%95%9C%EA%B8%80.ttf");
        assert_eq!(korean.status(), StatusCode::OK);
    }

    #[test]
    fn refuses_everything_else() {
        let folder = workspace();
        let root = Some(folder.path());
        for path in [
            "/fonts/../outside.ttf",
            "/fonts/..%2Foutside.ttf",
            "/fonts/%2e%2e%2foutside.ttf",
            "/fonts/..%5Coutside.ttf",
            "/fonts/%252e%252e%252foutside.ttf",
            "/fonts/inner/c.ttf",
            "/fonts/inner%2Fc.ttf",
            "/fonts/.h.ttf",
            "/fonts/note.txt",
            "/fonts/missing.ttf",
            "/fonts/%00.ttf",
            "/fonts/%ff.ttf",
            "/fonts/",
            "/fonts",
            "/outside.ttf",
            "/results/a.png",
            "//fonts/a%20b.woff2",
        ] {
            assert_eq!(get(root, path).status(), StatusCode::NOT_FOUND, "{path}");
        }
        let posted = respond(root, &|_| None, &Method::POST, "/fonts/a%20b.woff2", ORIGIN);
        assert_eq!(posted.status(), StatusCode::NOT_FOUND);
        let closed = get(None, "/fonts/a%20b.woff2");
        assert_eq!(closed.status(), StatusCode::NOT_FOUND);
    }

    #[cfg(unix)]
    #[test]
    fn refuses_links() {
        use std::os::unix::fs::symlink;

        let folder = workspace();
        let fonts = folder.path().join("fonts");
        symlink(folder.path().join("outside.ttf"), fonts.join("link.ttf")).unwrap();
        let response = get(Some(folder.path()), "/fonts/link.ttf");
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}
