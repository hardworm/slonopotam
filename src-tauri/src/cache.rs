//! Disk cache for the first page of each timeline, keyed by
//! (account uuid, kind, param). Rendered instantly on view show while the
//! network fetch is still in flight — the app opens with content instead
//! of a spinner. Notifications/timelines only; nothing secret is cached.

use std::path::PathBuf;

use crate::api::models::Status;

fn key_for(kind: &str, param: Option<&str>) -> String {
    let raw = match param {
        Some(p) => format!("{kind}:{p}"),
        None => kind.to_string(),
    };
    raw.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect()
}

fn file_for(data_dir: &std::path::Path, uuid: &str, kind: &str, param: Option<&str>) -> PathBuf {
    data_dir.join("cache").join(format!("tl-{}-{}.json", uuid, key_for(kind, param)))
}

/// Best-effort: cache failures must never break a fetch.
pub fn save_page(
    data_dir: &std::path::Path,
    uuid: &str,
    kind: &str,
    param: Option<&str>,
    items: &[Status],
) {
    let path = file_for(data_dir, uuid, kind, param);
    if let Some(dir) = path.parent() {
        if std::fs::create_dir_all(dir).is_err() {
            return;
        }
    }
    #[derive(serde::Serialize)]
    struct Saved<'a> {
        saved_at: u64, // unix seconds, debug aid only
        items: &'a [Status],
    }
    let saved_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(json) = serde_json::to_string(&Saved { saved_at, items }) {
        let _ = std::fs::write(&path, json);
    }
}

pub fn load_page(
    data_dir: &std::path::Path,
    uuid: &str,
    kind: &str,
    param: Option<&str>,
) -> Vec<Status> {
    #[derive(serde::Deserialize)]
    struct Saved {
        items: Vec<Status>,
    }
    std::fs::read_to_string(file_for(data_dir, uuid, kind, param))
        .ok()
        .and_then(|j| serde_json::from_str::<Saved>(&j).ok())
        .map(|s| s.items)
        .unwrap_or_default()
}

/// Drop every cached page for a removed account.
pub fn clear_account(data_dir: &std::path::Path, uuid: &str) {
    let dir = data_dir.join("cache");
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return;
    };
    for entry in entries.flatten() {
        if entry
            .file_name()
            .to_string_lossy()
            .contains(&format!("tl-{uuid}-"))
        {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn status(id: &str) -> Status {
        serde_json::from_value(serde_json::json!({ "id": id, "content": "x" })).unwrap()
    }

    #[test]
    fn page_round_trip_and_isolation() {
        let dir = std::env::temp_dir().join(format!("slono-cache-{}", std::process::id()));
        save_page(&dir, "u1", "home", None, &[status("1"), status("2")]);
        save_page(&dir, "u1", "tag", Some("mastodon"), &[status("3")]);
        save_page(&dir, "u2", "home", None, &[status("9")]);

        assert_eq!(load_page(&dir, "u1", "home", None).len(), 2);
        assert_eq!(load_page(&dir, "u1", "tag", Some("mastodon"))[0].id, "3");
        assert!(load_page(&dir, "u1", "home", Some("x")).is_empty());
        assert_eq!(load_page(&dir, "u2", "home", None).len(), 1);

        clear_account(&dir, "u1");
        assert!(load_page(&dir, "u1", "home", None).is_empty());
        assert_eq!(load_page(&dir, "u2", "home", None).len(), 1); // untouched
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn keys_are_file_safe() {
        assert_eq!(key_for("tag", Some("#mastodon!")), "tag__mastodon_");
        assert_eq!(key_for("link", Some("https://x.io/a?b=1")), "link_https___x_io_a_b_1");
    }
}
