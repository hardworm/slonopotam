//! The Fediverse speaks snake_case (`created_at`, `media_attachments`),
//! but our Rust models and the whole IPC contract are camelCase
//! (ARCHITECTURE.md §2). Without conversion serde silently drops every
//! multi-word field (`#[serde(default)]` hides the mismatch), so all JSON
//! coming FROM instances passes through here first, and streaming payloads
//! are converted before they reach the frontend.

use serde_json::{Map, Value};

/// Recursively rewrite object keys from snake_case to camelCase and drop
/// explicit `null` values. Mastodon sends `"in_reply_to_id": null` and
/// friends; serde's `#[serde(default)]` tolerates *missing* fields but
/// rejects `null` for `String`/`Vec`/… — dropping the key normalizes both
/// shapes into one. Arrays keep their nulls (they are positional).
pub fn to_camel(value: Value) -> Value {
    match value {
        Value::Object(map) => {
            let mut out = Map::with_capacity(map.len());
            for (k, v) in map {
                if v.is_null() {
                    continue;
                }
                out.insert(camel_key(&k), to_camel(v));
            }
            Value::Object(out)
        }
        Value::Array(items) => Value::Array(items.into_iter().map(to_camel).collect()),
        other => other,
    }
}

/// Same, but for a raw response body. Non-JSON bodies pass through untouched.
pub fn body_to_camel(body: String) -> String {
    match serde_json::from_str::<Value>(&body) {
        Ok(v) => to_camel(v).to_string(),
        Err(_) => body,
    }
}

fn camel_key(key: &str) -> String {
    if !key.contains('_') {
        return key.to_string();
    }
    let mut out = String::with_capacity(key.len());
    let mut up = false;
    for ch in key.chars() {
        if ch == '_' {
            up = true;
            continue;
        }
        out.push(if up { ch.to_ascii_uppercase() } else { ch });
        up = false;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::models::Status;

    #[test]
    fn camel_key_basics() {
        assert_eq!(camel_key("created_at"), "createdAt");
        assert_eq!(camel_key("media_attachments"), "mediaAttachments");
        assert_eq!(camel_key("id"), "id");
        assert_eq!(camel_key("alreadyCamel"), "alreadyCamel");
    }

    #[test]
    fn mastodon_status_round_trips_into_models() {
        // A realistic slice of `GET /api/v1/timelines/home` (snake_case).
        let body = r#"[{
            "id": "109", "created_at": "2026-12-12T10:00:00.000Z",
            "spoiler_text": "CW", "sensitive": true,
            "reblogs_count": 3, "favourites_count": 7, "replies_count": 1,
            "media_attachments": [{"id": "1", "type": "image", "url": "https://x/a.jpg",
                                   "preview_url": "https://x/a_s.jpg", "description": "hi"}],
            "account": {"id": "9", "username": "u", "acct": "u@host",
                        "display_name": "User One", "avatar": "https://x/av.png"}
        }]"#;
        let statuses: Vec<Status> =
            serde_json::from_str(&body_to_camel(body.to_string())).expect("parses");
        let s = &statuses[0];
        assert_eq!(s.created_at, "2026-12-12T10:00:00.000Z");
        assert_eq!(s.spoiler_text, "CW");
        assert!(s.sensitive);
        assert_eq!(s.reblogs_count, 3);
        assert_eq!(s.media_attachments.len(), 1);
        assert_eq!(s.media_attachments[0].preview_url, "https://x/a_s.jpg");
        assert_eq!(s.account.as_ref().unwrap().display_name, "User One");
    }

    #[test]
    fn explicit_nulls_do_not_break_parsing() {
        // The real page-2 killer: `"in_reply_to_id": null` (and friends).
        let body = r#"[{ "id": "7", "created_at": "2026-12-12T10:00:00.000Z",
            "in_reply_to_id": null, "in_reply_to_account_id": null,
            "edited_at": null, "reblog": null, "poll": null, "card": null,
            "content": "<p>x</p>", "application": null }]"#;
        let statuses: Vec<Status> =
            serde_json::from_str(&body_to_camel(body.to_string())).expect("parses");
        assert_eq!(statuses.len(), 1);
        assert_eq!(statuses[0].id, "7");
    }

    #[test]
    fn non_json_body_untouched() {
        assert_eq!(body_to_camel("<html>nope</html>".into()), "<html>nope</html>");
    }
}
