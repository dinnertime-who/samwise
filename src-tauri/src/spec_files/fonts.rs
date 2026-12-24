//! 워크스페이스 `fonts/` 바로 아래의 글꼴 파일. 링크는 열지 않는다.
//!
//! 글꼴 파일은 다른 사람에게 받은 것일 수 있으므로, 읽는 크기와 압축을 푼 크기에 상한을 두고
//! 해석 중의 panic은 그 파일의 문제로 바꾼다.

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use read_fonts::tables::os2::SelectionFlags;
use read_fonts::types::Tag;
use read_fonts::{FontRef, TableProvider};
use serde::Serialize;

use super::disk::{check_no_symlink, hash_of};
use crate::error::AppError;
#[cfg(any(debug_assertions, test))]
use crate::error::Result as AppResult;

/// 앱 화면에 워크스페이스의 파일을 넘기는 주소의 이름.
pub const FILE_SCHEME: &str = "samwise-file";
const FONT_FOLDER: &str = "fonts";

const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;
/// WOFF와 WOFF2를 푼 크기의 상한. wuff가 WOFF2에 두는 값과 같다.
const MAX_DECODED_BYTES: u64 = 128 * 1024 * 1024;

const URL_UNRESERVED: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'.')
    .remove(b'_')
    .remove(b'~');

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FontFile {
    pub family: String,
    pub weight_min: u16,
    pub weight_max: u16,
    pub italic: bool,
    pub file_name: String,
    /// 파일 내용의 sha256.
    pub hash: String,
    pub url: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FontProblemReason {
    Unreadable,
    Symlink,
    /// 글꼴 묶음(TTC)이거나 상한보다 큰 파일.
    Unsupported,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FontProblem {
    pub file_name: String,
    pub reason: FontProblemReason,
}

#[derive(Debug, Default, Serialize)]
pub struct FontList {
    pub fonts: Vec<FontFile>,
    pub problems: Vec<FontProblem>,
}

/// 글꼴 파일의 이름이면 `Content-Type`을 돌려준다. 폴더를 벗어나거나 숨은 이름은 `None`이다.
pub fn font_content_type(file_name: &str) -> Option<&'static str> {
    if file_name.starts_with('.') || file_name.contains(['/', '\\', '\0']) {
        return None;
    }
    let (_, extension) = file_name.rsplit_once('.')?;
    match extension.to_ascii_lowercase().as_str() {
        "ttf" => Some("font/ttf"),
        "otf" => Some("font/otf"),
        "woff" => Some("font/woff"),
        "woff2" => Some("font/woff2"),
        _ => None,
    }
}

/// `fonts/`의 글꼴 파일 하나를 읽는다. 이름은 `font_content_type`을 통과한 것이어야 한다.
pub fn read_font(root: &Path, file_name: &str) -> Result<Vec<u8>, FontProblemReason> {
    use FontProblemReason::{Symlink, Unreadable, Unsupported};
    if font_content_type(file_name).is_none() {
        return Err(Unreadable);
    }
    let relative = Path::new(FONT_FOLDER).join(file_name);
    check_no_symlink(root, &relative).map_err(|error| match error {
        AppError::Symlink(_) => Symlink,
        _ => Unreadable,
    })?;
    let path = root.join(relative);
    // 파이프 같은 것은 여는 것부터 끝나지 않으므로 먼저 거른다.
    let metadata = fs::symlink_metadata(&path).map_err(|_| Unreadable)?;
    if !metadata.is_file() {
        return Err(Unreadable);
    }
    if metadata.len() > MAX_FILE_BYTES {
        return Err(Unsupported);
    }
    let mut bytes = Vec::new();
    File::open(&path)
        .and_then(|file| file.take(MAX_FILE_BYTES + 1).read_to_end(&mut bytes))
        .map_err(|_| Unreadable)?;
    if bytes.len() as u64 > MAX_FILE_BYTES {
        return Err(Unsupported);
    }
    Ok(bytes)
}

/// `fonts/` 안의 글꼴 이름을 정렬해 돌려준다. 폴더와 숨은 항목은 뺀다.
fn font_names(folder: &Path) -> std::io::Result<Vec<String>> {
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    let mut names = Vec::new();
    for entry in entries {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if font_content_type(&name).is_some() && !entry.file_type()?.is_dir() {
            names.push(name);
        }
    }
    names.sort();
    Ok(names)
}

pub fn list_fonts(root: &Path) -> FontList {
    read_fonts(root, |_, _| {})
}

/// 글꼴을 `list_fonts`처럼 읽으면서 그 내용을 `folder`에 복사한다. 돌려주는 해시는 복사본의
/// 것이라, 뒤에 `fonts/`가 바뀌어도 함께 넘긴 파일과 어긋나지 않는다.
#[cfg(any(debug_assertions, test))]
pub(super) fn copy_fonts(root: &Path, folder: &Path) -> AppResult<Vec<(FontFile, PathBuf)>> {
    let mut copies = Vec::new();
    let mut failed = None;
    read_fonts(root, |font, bytes| {
        let path = folder.join(&font.file_name);
        match fs::write(&path, bytes) {
            Ok(()) => copies.push((font.clone(), path)),
            Err(error) => failed = Some(AppError::write_failed(&path, error)),
        }
    });
    failed.map_or(Ok(copies), Err)
}

/// 읽은 글꼴마다 그 내용과 함께 `found`를 부른다.
fn read_fonts(root: &Path, mut found: impl FnMut(&FontFile, &[u8])) -> FontList {
    let mut list = FontList::default();
    let folder = root.join(FONT_FOLDER);
    let folder_problem = |reason| FontProblem {
        file_name: FONT_FOLDER.to_owned(),
        reason,
    };
    if check_no_symlink(root, Path::new(FONT_FOLDER)).is_err() {
        list.problems
            .push(folder_problem(FontProblemReason::Symlink));
        return list;
    }
    let Ok(names) = font_names(&folder) else {
        list.problems
            .push(folder_problem(FontProblemReason::Unreadable));
        return list;
    };
    for file_name in names {
        match read_font_file(root, &file_name) {
            Ok((font, bytes)) => {
                found(&font, &bytes);
                list.fonts.push(font);
            }
            Err(reason) => list.problems.push(FontProblem { file_name, reason }),
        }
    }
    list
}

fn read_font_file(root: &Path, file_name: &str) -> Result<(FontFile, Vec<u8>), FontProblemReason> {
    let bytes = read_font(root, file_name)?;
    let face = parse(&bytes)?;
    let hash = hash_of(&bytes);
    let encoded = utf8_percent_encode(file_name, URL_UNRESERVED);
    let font = FontFile {
        family: face.family,
        weight_min: face.weight_min,
        weight_max: face.weight_max,
        italic: face.italic,
        url: format!("{}/{FONT_FOLDER}/{encoded}?v={hash}", url_origin()),
        file_name: file_name.to_owned(),
        hash,
    };
    Ok((font, bytes))
}

/// Windows의 웹뷰는 앱 전용 주소를 `http://<이름>.localhost`로 연다.
fn url_origin() -> String {
    if cfg!(windows) {
        format!("http://{FILE_SCHEME}.localhost")
    } else {
        format!("{FILE_SCHEME}://localhost")
    }
}

#[derive(Debug, PartialEq, Eq)]
struct Face {
    family: String,
    weight_min: u16,
    weight_max: u16,
    italic: bool,
}

/// 내용을 보고 압축을 풀어 읽는다. 확장자는 믿지 않는다.
fn parse(bytes: &[u8]) -> Result<Face, FontProblemReason> {
    use FontProblemReason::{Unreadable, Unsupported};
    const COLLECTION: &[u8] = b"ttcf";
    let decode_and_read = || {
        let decoded;
        let sfnt = match bytes.get(..4) {
            Some(b"wOFF" | b"wOF2") if bytes.get(4..8) == Some(COLLECTION) => {
                return Err(Unsupported);
            }
            Some(b"wOFF") => {
                check_woff_size(bytes)?;
                decoded = wuff::decompress_woff1(bytes).map_err(|_| Unreadable)?;
                &decoded[..]
            }
            Some(b"wOF2") => {
                decoded = wuff::decompress_woff2(bytes).map_err(|_| Unreadable)?;
                &decoded[..]
            }
            Some(COLLECTION) => return Err(Unsupported),
            _ => bytes,
        };
        read_face(&FontRef::new(sfnt).map_err(|_| Unreadable)?).ok_or(Unreadable)
    };
    catch_unwind(AssertUnwindSafe(decode_and_read)).unwrap_or(Err(Unreadable))
}

/// wuff는 WOFF의 표마다 머리글에 적힌 크기만큼 먼저 할당하므로, 적힌 크기의 합을 먼저 본다.
fn check_woff_size(bytes: &[u8]) -> Result<(), FontProblemReason> {
    const HEADER: usize = 44;
    const ENTRY: usize = 20;
    let number = |at: usize, length: usize| {
        let field = bytes.get(at..at + length)?;
        Some(
            field
                .iter()
                .fold(0u64, |sum, byte| sum << 8 | u64::from(*byte)),
        )
    };
    let tables = number(12, 2).ok_or(FontProblemReason::Unreadable)?;
    let mut total = 0;
    for table in 0..tables as usize {
        let entry = HEADER + table * ENTRY;
        let (Some(stored), Some(original)) = (number(entry + 8, 4), number(entry + 12, 4)) else {
            return Err(FontProblemReason::Unreadable);
        };
        total += stored.max(original);
        if total > MAX_DECODED_BYTES {
            return Err(FontProblemReason::Unsupported);
        }
    }
    Ok(())
}

fn read_face(font: &FontRef<'_>) -> Option<Face> {
    // 타이포그래피 가족 이름(16)이 가족 이름(1)보다 앞선다.
    let family = name(font, 16).or_else(|| name(font, 1))?;
    let os2 = font.os2().ok();
    let head = font.head().ok();
    let style_bit = |bit: u16| {
        head.as_ref()
            .is_some_and(|head| head.mac_style().bits() & bit != 0)
    };
    let weight_axis = font.fvar().ok().and_then(|fvar| {
        let axes = fvar.axes().ok()?;
        let axis = axes
            .iter()
            .find(|axis| axis.axis_tag() == Tag::new(b"wght"))?;
        Some((axis.min_value().to_f64(), axis.max_value().to_f64()))
    });
    let (weight_min, weight_max) = weight_axis.unwrap_or_else(|| {
        let weight = match &os2 {
            Some(os2) => f64::from(os2.us_weight_class()),
            None if style_bit(1) => 700.0,
            None => 400.0,
        };
        (weight, weight)
    });
    // CSS의 font-weight가 받는 범위다.
    let css_weight = |weight: f64| weight.round().clamp(1.0, 1000.0) as u16;
    let italic = match &os2 {
        Some(os2) => os2
            .fs_selection()
            .intersects(SelectionFlags::ITALIC | SelectionFlags::OBLIQUE),
        None => style_bit(2),
    };
    Some(Face {
        family,
        weight_min: css_weight(weight_min),
        weight_max: css_weight(weight_max.max(weight_min)),
        italic,
    })
}

/// 영어 이름을 먼저 고르고, 없으면 읽을 수 있는 첫 이름을 쓴다.
fn name(font: &FontRef<'_>, id: u16) -> Option<String> {
    let table = font.name().ok()?;
    table
        .name_record()
        .iter()
        .filter(|record| record.name_id().to_u16() == id)
        .filter_map(|record| {
            let value: String = record.string(table.string_data()).ok()?.chars().collect();
            let value = value.trim().to_owned();
            let rank = match (record.platform_id(), record.language_id()) {
                (3, 0x0409) => 0,
                (1, 0) => 1,
                (0, _) => 2,
                _ => 3,
            };
            (!value.is_empty()).then_some((rank, value))
        })
        .min_by_key(|(rank, _)| *rank)
        .map(|(_, value)| value)
}

/// 바뀜을 알아보는 데 쓰는 글꼴 파일의 크기와 바뀐 시각. 내용은 읽지 않는다.
pub(super) type FontStamps = BTreeMap<PathBuf, (u64, Option<SystemTime>)>;

pub(super) fn font_stamps(root: &Path) -> FontStamps {
    let folder = root.join(FONT_FOLDER);
    let stamp = |path: PathBuf| {
        let metadata = fs::symlink_metadata(&path).ok()?;
        Some((path, (metadata.len(), metadata.modified().ok())))
    };
    if fs::symlink_metadata(&folder).is_ok_and(|metadata| metadata.is_symlink()) {
        return stamp(folder).into_iter().collect();
    }
    font_names(&folder)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|name| stamp(folder.join(name)))
        .collect()
}

#[cfg(test)]
pub(super) mod tests;
