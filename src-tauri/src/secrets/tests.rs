use super::commands::{PasswordStatus, register, status};
use super::*;
use crate::cleanup::Cleanup;

const SECRET: &str = "s3cret-pass";

fn key(role: &str) -> RoleKey {
    let id = |value: &str| Id::new(value).unwrap();
    RoleKey {
        workspace_id: id("w1"),
        project_id: id("p1"),
        role_id: id(role),
    }
}

fn password(value: &str) -> Password {
    Password::new(value.to_owned()).unwrap()
}

#[test]
fn reads_an_origin_the_way_a_browser_does() {
    for (address, origin) in [
        ("http://localhost:80/admin", "http://localhost"),
        (
            "HTTPS://Staging.Company.com:443",
            "https://staging.company.com",
        ),
        ("https://127.0.0.1:8443/a/b", "https://127.0.0.1:8443"),
        ("http://user:pw@example.com", "http://example.com"),
    ] {
        assert_eq!(origin_of(address).unwrap(), origin, "{address}");
    }
    for address in ["localhost:3000", "file:///tmp/a", "data:text/plain,x", ""] {
        assert!(origin_of(address).is_err(), "{address}");
    }
}

#[test]
fn keeps_the_origin_with_the_password_and_never_shows_the_password() {
    let folder = tempfile::TempDir::new().unwrap();
    let cleanup = Cleanup::new(folder.path());
    let store = MemoryStore::default();
    let key = key("admin");
    assert!(matches!(status(&store, &key), PasswordStatus::Missing));

    for (value, address) in [
        ("first", "http://localhost:3000/admin"),
        (SECRET, "https://staging.company.com"),
    ] {
        register(&store, &cleanup, &key, password(value), address).unwrap();
    }
    let saved = store.read(&key).unwrap().unwrap();
    assert_eq!(saved.password, password(SECRET));
    let shown = status(&store, &key);
    let json = serde_json::to_string(&shown).unwrap();
    assert_eq!(
        json,
        r#"{"state":"registered","origin":"https://staging.company.com"}"#
    );
    assert!(!format!("{saved:?}").contains(SECRET));

    store.delete(&key).unwrap();
    store.delete(&key).unwrap();
    assert!(matches!(status(&store, &key), PasswordStatus::Missing));

    let refused = register(&store, &cleanup, &key, password(SECRET), "ftp://a");
    let error = refused.unwrap_err();
    assert!(!format!("{error} {error:?}").contains(SECRET));

    store.fail_with(Some(StoreError {
        reason: Unavailable::Denied,
        message: "거절".into(),
    }));
    assert!(matches!(
        status(&store, &key),
        PasswordStatus::Unavailable {
            reason: Unavailable::Denied,
            ..
        }
    ));
}

/// 임시 키체인 파일만 쓴다. 사용자의 키체인은 검색 목록에 있어도 보지 않는다.
#[cfg(target_os = "macos")]
#[test]
fn stores_in_a_keychain_file_and_tells_that_it_is_locked() {
    use security_framework::os::macos::keychain::{CreateOptions, SecKeychain};

    let _no_prompt = SecKeychain::disable_user_interaction().unwrap();
    let folder = tempfile::TempDir::new().unwrap();
    let path = folder.path().join("test.keychain");
    CreateOptions::new()
        .password("keychain-password")
        .create(&path)
        .unwrap();
    let store = keychain::Keychain::file(path.clone());
    let key = key("admin");
    let credential = |value: &str, origin: &str| Credential {
        password: password(value),
        origin: origin.to_owned(),
    };

    assert_eq!(store.read(&key).unwrap(), None);
    store.delete(&key).unwrap();
    store
        .write(
            &key,
            &credential("첫 \"비밀번호\"", "http://localhost:3000"),
        )
        .unwrap();
    let changed = credential(SECRET, "https://staging.company.com");
    store.write(&key, &changed).unwrap();
    assert_eq!(store.read(&key).unwrap(), Some(changed.clone()));

    lock(&path);
    let locked = store.read(&key).unwrap_err();
    assert_eq!(locked.reason, Unavailable::Locked, "{locked}");
    assert!(!format!("{locked} {locked:?}").contains(SECRET));

    let mut keychain = SecKeychain::open(&path).unwrap();
    keychain.unlock(Some("keychain-password")).unwrap();
    store.delete(&key).unwrap();
    assert_eq!(store.read(&key).unwrap(), None);

    let missing = keychain::Keychain::file(folder.path().join("none.keychain"));
    assert_eq!(
        missing.write(&key, &changed).unwrap_err().reason,
        Unavailable::Failed
    );
}

#[cfg(target_os = "macos")]
fn lock(path: &std::path::Path) {
    let status = std::process::Command::new("/usr/bin/security")
        .arg("lock-keychain")
        .arg(path)
        .status()
        .unwrap();
    assert!(status.success());
}
