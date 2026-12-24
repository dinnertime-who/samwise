use std::fs;

use tempfile::TempDir;

use super::*;

type Tables = Vec<([u8; 4], Vec<u8>)>;

fn be16(values: &[u16]) -> Vec<u8> {
    values
        .iter()
        .flat_map(|value| value.to_be_bytes())
        .collect()
}

/// `(nameID, 글자)`를 Windows 영어 이름으로 담는다.
fn name_table(names: &[(u16, &str)]) -> Vec<u8> {
    let mut records = Vec::new();
    let mut strings = Vec::new();
    for (id, value) in names {
        let encoded = be16(&value.encode_utf16().collect::<Vec<_>>());
        records.extend(be16(&[3, 1, 0x0409, *id]));
        records.extend(be16(&[encoded.len() as u16, strings.len() as u16]));
        strings.extend(encoded);
    }
    let count = names.len() as u16;
    [be16(&[0, count, 6 + 12 * count]), records, strings].concat()
}

fn os2_table(weight: u16, fs_selection: u16) -> Vec<u8> {
    let mut table = vec![0; 78];
    table[4..6].copy_from_slice(&weight.to_be_bytes());
    table[62..64].copy_from_slice(&fs_selection.to_be_bytes());
    table
}

fn wght_axis(min: u16, max: u16) -> Vec<u8> {
    let mut table = be16(&[1, 0, 16, 2, 1, 20, 0, 8]);
    table.extend(b"wght");
    for value in [min, min, max] {
        table.extend(be16(&[value, 0]));
    }
    table.extend(be16(&[0, 256]));
    table
}

fn padded(mut bytes: Vec<u8>) -> Vec<u8> {
    bytes.resize(bytes.len().next_multiple_of(4), 0);
    bytes
}

fn sfnt(tables: &Tables) -> Vec<u8> {
    let count = tables.len() as u16;
    let mut font = [
        0x0001_0000u32.to_be_bytes().to_vec(),
        be16(&[count, 0, 0, 0]),
    ]
    .concat();
    let mut offset = 12 + 16 * tables.len();
    let mut data = Vec::new();
    for (tag, table) in tables {
        font.extend(tag);
        for value in [0, offset as u32, table.len() as u32] {
            font.extend(value.to_be_bytes());
        }
        let table = padded(table.clone());
        offset += table.len();
        data.extend(table);
    }
    [font, data].concat()
}

/// 표를 압축하지 않고 담은 WOFF.
fn woff(tables: &Tables) -> Vec<u8> {
    let mut entries = Vec::new();
    let mut data = Vec::new();
    for (tag, table) in tables {
        let offset = (44 + 20 * tables.len() + data.len()) as u32;
        entries.extend(tag);
        for value in [offset, table.len() as u32, table.len() as u32, 0] {
            entries.extend(value.to_be_bytes());
        }
        data.extend(padded(table.clone()));
    }
    let length = 44 + entries.len() + data.len();
    let mut header = b"wOFF".to_vec();
    header.extend(0x0001_0000u32.to_be_bytes());
    header.extend((length as u32).to_be_bytes());
    header.extend(be16(&[tables.len() as u16, 0]));
    header.resize(44, 0);
    header[16..20].copy_from_slice(&(length as u32).to_be_bytes());
    [header, entries, data].concat()
}

/// 압축하지 않은 Brotli 블록 하나에 표를 담은 WOFF2.
fn woff2(tables: &Tables) -> Vec<u8> {
    let data: Vec<u8> = tables.iter().flat_map(|(_, table)| table.clone()).collect();
    let block = ((data.len() as u32 - 1) << 4) | (1 << 20);
    let mut compressed = block.to_le_bytes()[..3].to_vec();
    compressed.extend(&data);
    compressed.push(3);
    let mut entries = Vec::new();
    for (tag, table) in tables {
        entries.push(63);
        entries.extend(tag);
        let length = table.len() as u32;
        if length >= 128 {
            entries.push(0x80 | (length >> 7) as u8);
        }
        entries.push((length & 0x7f) as u8);
    }
    let length = (48 + entries.len() + compressed.len()).next_multiple_of(4);
    let mut header = b"wOF2".to_vec();
    header.extend(0x0001_0000u32.to_be_bytes());
    header.extend((length as u32).to_be_bytes());
    header.extend(be16(&[tables.len() as u16, 0]));
    header.extend((sfnt(tables).len() as u32).to_be_bytes());
    header.extend((compressed.len() as u32).to_be_bytes());
    header.resize(48, 0);
    padded([header, entries, compressed].concat())
}

fn variable_tables() -> Tables {
    vec![
        (*b"OS/2", os2_table(400, 0)),
        (*b"fvar", wght_axis(45, 920)),
        (*b"name", name_table(&[(1, "Sample Variable")])),
    ]
}

fn italic_tables() -> Tables {
    let names = name_table(&[(1, "Sample Light"), (16, "Sample")]);
    vec![(*b"OS/2", os2_table(300, 1)), (*b"name", names)]
}

/// 다른 기능의 테스트가 쓰는 글꼴 파일.
pub fn sample_font() -> Vec<u8> {
    sfnt(&italic_tables())
}

struct Workspace(TempDir);

impl Workspace {
    fn new() -> Self {
        let folder = TempDir::new().unwrap();
        fs::create_dir(folder.path().join("fonts")).unwrap();
        Self(folder)
    }

    fn put(&self, name: &str, bytes: &[u8]) {
        fs::write(self.0.path().join("fonts").join(name), bytes).unwrap();
    }

    fn list(&self) -> FontList {
        list_fonts(self.0.path())
    }
}

fn problem(file_name: &str, reason: FontProblemReason) -> FontProblem {
    FontProblem {
        file_name: file_name.to_owned(),
        reason,
    }
}

#[test]
fn reads_family_weight_and_style_from_each_format() {
    let workspace = Workspace::new();
    workspace.put("a b.ttf", &sfnt(&italic_tables()));
    workspace.put("b.otf", &sfnt(&variable_tables()));
    workspace.put("c.woff", &woff(&italic_tables()));
    workspace.put("d.WOFF2", &woff2(&variable_tables()));
    workspace.put("readme.txt", b"license");
    workspace.put(".hidden.ttf", b"x");
    let list = workspace.list();
    assert_eq!(list.problems, []);
    let faces: Vec<_> = list
        .fonts
        .iter()
        .map(|font| {
            let weights = (font.weight_min, font.weight_max);
            (
                font.file_name.as_str(),
                font.family.as_str(),
                weights,
                font.italic,
            )
        })
        .collect();
    assert_eq!(
        faces,
        [
            ("a b.ttf", "Sample", (300, 300), true),
            ("b.otf", "Sample Variable", (45, 920), false),
            ("c.woff", "Sample", (300, 300), true),
            ("d.WOFF2", "Sample Variable", (45, 920), false),
        ]
    );
    let first = &list.fonts[0];
    assert_eq!(first.hash, hash_of(&sfnt(&italic_tables())));
    let url = format!("{}/fonts/a%20b.ttf?v={}", url_origin(), first.hash);
    assert_eq!(first.url, url);
}

#[test]
fn reports_broken_and_unsupported_files() {
    use FontProblemReason::{Unreadable, Unsupported};
    let workspace = Workspace::new();
    workspace.put("broken.ttf", b"not a font");
    workspace.put("broken.woff2", b"wOF2\0\x01\0\0garbage");
    workspace.put("collection.ttf", b"ttcf\0\x01\0\0\0\0\0\0");
    workspace.put("empty.otf", b"");
    workspace.put("nameless.ttf", &sfnt(&vec![(*b"OS/2", os2_table(400, 0))]));
    let mut bomb = woff(&italic_tables());
    bomb[56..60].copy_from_slice(&u32::MAX.to_be_bytes());
    workspace.put("oversized-table.woff", &bomb);
    let huge = fs::File::create(workspace.0.path().join("fonts/huge.ttf")).unwrap();
    huge.set_len(MAX_FILE_BYTES + 1).unwrap();
    let list = workspace.list();
    assert_eq!(list.fonts, []);
    assert_eq!(
        list.problems,
        [
            problem("broken.ttf", Unreadable),
            problem("broken.woff2", Unreadable),
            problem("collection.ttf", Unsupported),
            problem("empty.otf", Unreadable),
            problem("huge.ttf", Unsupported),
            problem("nameless.ttf", Unreadable),
            problem("oversized-table.woff", Unsupported),
        ]
    );
}

/// 어디서 잘리거나 바뀐 파일도 panic 없이 끝난다.
#[test]
fn survives_truncated_and_flipped_fonts() {
    let tables = variable_tables();
    for font in [sfnt(&tables), woff(&tables), woff2(&tables)] {
        for at in 0..font.len() {
            let _ = parse(&font[..at]);
            for value in [0x00, 0x7f, 0xff] {
                let mut changed = font.clone();
                changed[at] = value;
                let _ = parse(&changed);
            }
        }
    }
}

#[cfg(unix)]
#[test]
fn does_not_follow_links() {
    use std::os::unix::fs::symlink;

    let outside = TempDir::new().unwrap();
    let target = outside.path().join("real.ttf");
    fs::write(&target, sfnt(&italic_tables())).unwrap();

    let workspace = Workspace::new();
    symlink(&target, workspace.0.path().join("fonts/link.ttf")).unwrap();
    let list = workspace.list();
    assert_eq!(list.fonts, []);
    assert_eq!(
        list.problems,
        [problem("link.ttf", FontProblemReason::Symlink)]
    );
    assert_eq!(
        read_font(workspace.0.path(), "link.ttf"),
        Err(FontProblemReason::Symlink)
    );

    let linked = TempDir::new().unwrap();
    symlink(outside.path(), linked.path().join("fonts")).unwrap();
    let list = list_fonts(linked.path());
    assert_eq!(list.fonts, []);
    assert_eq!(
        list.problems,
        [problem("fonts", FontProblemReason::Symlink)]
    );
    assert_eq!(
        read_font(linked.path(), "real.ttf"),
        Err(FontProblemReason::Symlink)
    );
}

#[test]
fn a_folder_without_fonts_is_empty() {
    let folder = TempDir::new().unwrap();
    let list = list_fonts(folder.path());
    assert!(list.fonts.is_empty() && list.problems.is_empty());
}
