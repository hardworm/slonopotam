//! Tauri event names (Rust -> JS). Keep in sync with `frontend/src/core/ipc.js`.

/// Live stream event. Payload: `{ topic, event, payload }`
/// where `topic` is a Mastodon stream name (`user`, `user:notification`, ...)
/// and `event`/`payload` are as delivered by Mastodon streaming API.
pub const STREAM_EVENT: &str = "stream-event";
