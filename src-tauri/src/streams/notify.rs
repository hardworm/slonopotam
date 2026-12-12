//! Desktop notifications for user-stream events: part of the background
//! service — mentions/favorites/boosts/follows reach the OS notification
//! server even while the window is hidden. Fed from `hub::handle_message`,
//! so it works purely off the permanent subscription (see `bg.rs`).

use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::state::AppState;

/// Inspect every streaming message; only the `user` topic is interesting.
pub fn maybe_notify(app: &AppHandle, topic: &str, event: &str, payload: &serde_json::Value) {
    if topic != "user" {
        return;
    }
    if !app.state::<AppState>().settings.lock().unwrap().desktop_notifications {
        return;
    }
    // Mastodon delivers event payloads as JSON *strings* (hub keeps that
    // shape for the frontend) — parse our own copy here.
    let p: serde_json::Value = match payload {
        serde_json::Value::String(s) => serde_json::from_str(s).unwrap_or_default(),
        other => other.clone(),
    };
    match event {
        "mention" => {
            let name = p["account"]["displayName"]
                .as_str()
                .filter(|s| !s.is_empty())
                .or_else(|| p["account"]["acct"].as_str())
                .unwrap_or("someone");
            let body = format!("{name}: {}", plain(p["content"].as_str().unwrap_or("")));
            send(app, "New mention", &body);
        }
        "favourite" => notify_actor(app, &p, "New favorite", "favorited your post"),
        "reblog" => notify_actor(app, &p, "New boost", "boosted your post"),
        "follow" => notify_actor(app, &p, "New follower", "followed you"),
        "follow_request" => notify_actor(app, &p, "Follow request", "requested to follow you"),
        "emoji_reaction" | "pleroma:emoji_reaction" => {
            notify_actor(app, &p, "New reaction", "reacted to your post")
        }
        _ => {}
    }
}

/// favourite/reblog/follow payloads carry only `{"from": accountId}` —
/// resolve the name asynchronously so the toast can say "X liked your post".
fn notify_actor(app: &AppHandle, p: &serde_json::Value, title: &str, verb: &str) {
    let fallback = format!("Someone {verb}");
    let state = app.state::<AppState>();
    let from = p["from"].as_str().map(str::to_string);
    let account = match state.accounts.lock().unwrap().active_account() {
        Ok(a) => a.clone(),
        Err(_) => {
            send(app, title, &fallback);
            return;
        }
    };
    let (Some(from), http) = (from, state.http.clone()) else {
        send(app, title, &fallback);
        return;
    };
    let (app, title, verb) = (app.clone(), title.to_string(), verb.to_string());
    tauri::async_runtime::spawn(async move {
        let name = crate::net::endpoints::accounts::fetch_account(&http, &account, &from)
            .await
            .map(|a| {
                if a.display_name.is_empty() {
                    a.username
                } else {
                    a.display_name
                }
            })
            .unwrap_or_else(|_| "Someone".to_string());
        let body = if name == "Someone" { fallback } else { format!("{name} {verb}") };
        send(&app, &title, &body);
    });
}

fn send(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

const MAX_PLAIN: usize = 120;

/// Rough HTML -> one-line plain text for notification bodies.
fn plain(html: &str) -> String {
    let mut out = String::new();
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    for (from, to) in [
        ("&amp;", "&"),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", "\""),
        ("&#39;", "'"),
        ("&nbsp;", " "),
    ] {
        out = out.replace(from, to);
    }
    let one_line = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if one_line.chars().count() > MAX_PLAIN {
        let cut: String = one_line.chars().take(MAX_PLAIN).collect();
        format!("{cut}…")
    } else {
        one_line
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_strips_tags_entities_and_truncates() {
        assert_eq!(plain("<p>Hello <b>world</b></p>"), "Hello world");
        assert_eq!(plain("<p>a &amp; b &#39;c&#39;</p>"), "a & b 'c'");
        let long = plain(&format!("<p>{}</p>", "x".repeat(200)));
        assert_eq!(long.chars().count(), MAX_PLAIN + 1); // 120 + ellipsis
        assert!(long.ends_with('…'));
    }
}
