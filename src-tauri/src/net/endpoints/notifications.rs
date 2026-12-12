//! Notification list and read markers. Mark-read routing picks Mastodon
//! markers vs the pleroma endpoint via `api/compat.rs`.

use serde_json::json;

use crate::api::compat::Backend;
use crate::api::models::Notification;
use crate::api::pagination::Page;
use crate::auth::store::StoredAccount;
use crate::error::AppResult;
use crate::net;

pub async fn list(
    http: &reqwest::Client,
    acc: &StoredAccount,
    continuation: Option<&str>,
    limit: u32,
) -> AppResult<(Vec<Notification>, Page)> {
    let (path, query) = match continuation {
        Some(url) => (url.to_string(), vec![]),
        None => (
            "/api/v1/notifications".to_string(),
            vec![("limit", super::timelines::clamp_limit(limit).to_string())],
        ),
    };
    net::get_json_page::<Vec<Notification>>(http, acc, &path, &query).await
}

pub async fn mark_read(
    http: &reqwest::Client,
    acc: &StoredAccount,
    backend: Backend,
    last_read_id: &str,
) -> AppResult<()> {
    // Mastodon 3.0+: POST /api/v1/markers. Ignore failures on old/odd servers.
    let _ = net::post_json(
        http,
        acc,
        "/api/v1/markers",
        json!({ "notifications": { "last_read_id": last_read_id } }),
    )
    .await;
    // Pleroma/Akkoma need their own endpoint as well.
    if matches!(backend, Backend::Pleroma | Backend::Akkoma) {
        let _ = net::post_json(
            http,
            acc,
            "/api/v1/pleroma/notifications/read",
            json!({ "max_id": last_read_id }),
        )
        .await;
    }
    Ok(())
}
