//! Mastodon Web API streaming: one WebSocket per topic, 30s keepalive pings,
//! exponential reconnect backoff 1->6s,
//! events fanned out to the frontend as Tauri events.

use std::collections::HashMap;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::task::JoinHandle;
use tokio_tungstenite::tungstenite::Message;

use crate::auth::store::StoredAccount;
use crate::events::STREAM_EVENT;

pub struct StreamHandle {
    pub task: JoinHandle<()>,
    pub subs: usize,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TopicEvent {
    pub topic: String,
    pub event: String,
    pub payload: serde_json::Value,
}

pub type StreamRegistry = HashMap<String, StreamHandle>;

pub fn ws_url(acc: &StoredAccount, topic: &str) -> String {
    let origin = acc
        .streaming_url
        .clone()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| acc.instance.clone());
    let origin = origin.trim_end_matches('/').to_string();
    // tungstenite only speaks ws/wss; instances hand us https (or wss in
    // `urls.streamingApi`).
    let origin = match origin.strip_prefix("https://") {
        Some(rest) => format!("wss://{rest}"),
        None => match origin.strip_prefix("http://") {
            Some(rest) => format!("ws://{rest}"),
            None => origin,
        },
    };
    // "hashtag:foo" -> stream=hashtag&tag=foo; other topics pass through.
    let (stream, tag) = match topic.split_once(':') {
        Some(("hashtag", t)) => ("hashtag".to_string(), Some(t.to_string())),
        _ => (topic.to_string(), None),
    };
    let enc = |s: &str| url::form_urlencoded::byte_serialize(s.as_bytes()).collect::<String>();
    let tag_part = tag.map(|t| format!("&tag={}", enc(&t))).unwrap_or_default();
    format!(
        "{origin}/api/v1/streaming?stream={}&access_token={}{}",
        enc(&stream),
        enc(&acc.access_token),
        tag_part,
    )
}

pub fn subscribe(
    app: AppHandle,
    registry: &mut StreamRegistry,
    acc: &StoredAccount,
    topic: String,
) {
    if let Some(h) = registry.get_mut(&topic) {
        h.subs += 1;
        return;
    }
    let url = ws_url(acc, &topic);
    let task = tokio::spawn(run_socket(app, topic.clone(), url));
    registry.insert(
        topic,
        StreamHandle { task, subs: 1 },
    );
}

pub fn unsubscribe(registry: &mut StreamRegistry, topic: &str) {
    if let Some(h) = registry.get_mut(topic) {
        h.subs -= 1;
        if h.subs == 0 {
            h.task.abort();
            registry.remove(topic);
        }
    }
}

/// Used on account switch/removal: all sockets die, the frontend re-subscribes.
pub fn drop_all(registry: &mut StreamRegistry) {
    for (_, h) in registry.drain() {
        h.task.abort();
    }
}

async fn run_socket(app: AppHandle, topic: String, url: String) {
    let mut delay_secs = 1u64;
    loop {
        match tokio_tungstenite::connect_async(&url).await {
            Ok((mut ws, _)) => {
                delay_secs = 1;
                let mut ticker = tokio::time::interval(Duration::from_secs(30));
                loop {
                    tokio::select! {
                        _ = ticker.tick() => {
                            if ws.send(Message::Ping(vec![0u8].into())).await.is_err() {
                                break;
                            }
                        }
                        msg = ws.next() => {
                            match msg {
                                Some(Ok(Message::Text(text))) => handle_message(&app, &topic, &text),
                                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                                _ => {}
                            }
                        }
                    }
                }
                let _ = ws.close(None).await;
            }
            Err(e) => {
                eprintln!("[stream:{topic}] connect failed: {e}");
            }
        }
        tokio::time::sleep(Duration::from_secs(delay_secs)).await;
        delay_secs = (delay_secs * 2).min(6);
    }
}

fn handle_message(app: &AppHandle, topic: &str, text: &str) {
    let Ok(v) = serde_json::from_str::<serde_json::Value>(text) else {
        return;
    };
    let event = v["event"].as_str().unwrap_or("").to_string();
    if event.is_empty() {
        return;
    }
    // Same snake_case -> camelCase normalization as REST responses, so the
    // frontend sees one shape no matter where an entity came from.
    // Same snake_case -> camelCase normalization as REST responses. Mastodon
    // sends the payload as a JSON *string*, so parse it, convert, re-encode.
    let payload = match v.get("payload") {
        Some(serde_json::Value::String(s)) => match serde_json::from_str::<serde_json::Value>(s) {
            Ok(inner) => serde_json::Value::String(crate::api::json_case::to_camel(inner).to_string()),
            Err(_) => serde_json::Value::String(s.clone()),
        },
        Some(other) => crate::api::json_case::to_camel(other.clone()),
        None => serde_json::Value::Null,
    };
    let _ = app.emit(
        STREAM_EVENT,
        TopicEvent {
            topic: topic.to_string(),
            event: event.clone(),
            payload: payload.clone(),
        },
    );
    // Background service hook: desktop notifications.
    super::notify::maybe_notify(app, topic, &event, &payload);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn acc(streaming: Option<&str>) -> StoredAccount {
        serde_json::from_value(serde_json::json!({
            "uuid": "u1",
            "instance": "https://mastodon.example/",
            "backend": "mastodon",
            "features": {
                "quotePosting": false,
                "emojiReactions": "none",
                "groupNotifications": false,
                "localOnly": false
            },
            "streamingUrl": streaming,
            "clientId": "c",
            "clientSecret": "s",
            "accessToken": "tok&n",
            "profile": { "id": "1" }
        }))
        .expect("fixture account")
    }

    #[test]
    fn ws_url_upgrades_https_instance_to_wss() {
        let u = ws_url(&acc(None), "user");
        assert!(
            u.starts_with("wss://mastodon.example/api/v1/streaming?stream=user&access_token="),
            "{u}"
        );
        assert!(u.contains("tok%26n"), "{u}");
    }

    #[test]
    fn ws_url_keeps_wss_streaming_api_and_encodes_tag() {
        let u = ws_url(&acc(Some("wss://stream.example")), "hashtag:#mastodon");
        assert!(
            u.starts_with("wss://stream.example/api/v1/streaming?stream=hashtag&access_token="),
            "{u}"
        );
        assert!(u.contains("&tag=%23mastodon"), "{u}");
    }
}
