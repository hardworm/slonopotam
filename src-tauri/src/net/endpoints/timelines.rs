//! `GET /api/v1/timelines/...` and friends — pagination via Link header.

use serde::Serialize;

use crate::auth::store::StoredAccount;
use crate::error::{AppError, AppResult};
use crate::api::models::Status;
use crate::api::pagination::Page;
use crate::net;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelinePage {
    pub items: Vec<Status>,
    pub page: Page,
}

pub fn clamp_limit(limit: u32) -> u32 {
    limit.clamp(10, 40) // the range the Mastodon API accepts
}

/// Resolve (kind, param) to an API path.
pub fn path_for(kind: &str, param: Option<&str>) -> AppResult<String> {
    let path = match kind {
        "home" => "/api/v1/timelines/home".into(),
        "public" => "/api/v1/timelines/public".to_string(),
        "tag" => format!("/api/v1/timelines/tag/{}", param.unwrap_or("")),
        "link" => format!(
            "/api/v1/timelines/link?url={}",
            url::form_urlencoded::byte_serialize(param.unwrap_or("").as_bytes()).collect::<String>()
        ),
        "bookmarks" => "/api/v1/bookmarks".into(),
        "favourites" => "/api/v1/favourites".into(),
        "account" => format!("/api/v1/accounts/{}/statuses", param.unwrap_or("")),
        other => return Err(AppError::new("bad_request", format!("unknown timeline kind: {other}"))),
    };
    Ok(path)
}

pub async fn fetch(
    http: &reqwest::Client,
    acc: &StoredAccount,
    kind: &str,
    param: Option<&str>,
    continuation: Option<&str>, // absolute URL from the previous page's Link header
    limit: u32,
) -> AppResult<TimelinePage> {
    let (path, query): (String, Vec<(&str, String)>) = match continuation {
        Some(url) => (url.to_string(), vec![]),
        None => {
            let mut q = vec![("limit", clamp_limit(limit).to_string())];
            if kind == "public" && param == Some("local") {
                q.push(("local", "true".into()));
            }
            (path_for(kind, param)?, q)
        }
    };
    let (items, page) = net::get_json_page::<Vec<Status>>(http, acc, &path, &query).await?;
    Ok(TimelinePage { items, page })
}

#[cfg(test)]
mod live {
    use super::*;
    use crate::api::compat::{Backend, Features, ReactionStyle};
    use crate::auth::store::StoredAccount;

    /// `cargo test -- --ignored` — proves the snake_case→camelCase boundary
    /// against a real instance's public timeline (no auth needed).
    #[tokio::test]
    #[ignore = "network"]
    async fn live_public_timeline_deserializes() {
        let acc = StoredAccount {
            uuid: "t".into(),
            instance: "https://fosstodon.org".into(),
            backend: Backend::Mastodon,
            features: Features {
                quote_posting: false,
                emoji_reactions: ReactionStyle::None,
                group_notifications: false,
                local_only: false,
            },
            streaming_url: None,
            client_id: "c".into(),
            client_secret: "s".into(),
            access_token: "none".into(),
            profile: Default::default(),
        };
        let http = reqwest::Client::builder()
            .user_agent(crate::net::user_agent())
            .build()
            .unwrap();
        let page = fetch(&http, &acc, "public", None, None, 20)
            .await
            .expect("public timeline fetch");
        assert!(!page.items.is_empty(), "no statuses parsed");
        let s = page.items.iter().find(|s| !s.content.is_empty()).expect("content");
        assert!(!s.created_at.is_empty(), "created_at lost");
        assert!(s.account.as_ref().map(|a| !a.id.is_empty()).unwrap_or(false), "account lost");
        assert!(page.page.next.is_some(), "Link pagination header lost");
        let with_media = page.items.iter().find(|s| !s.media_attachments.is_empty());
        if let Some(m) = with_media {
            assert!(!m.media_attachments[0].kind.is_empty(), "attachment kind lost");
            assert!(!m.media_attachments[0].preview_url.is_empty(), "preview_url lost");
        }
        // Page 2 via the Link header — this is where real-world nulls live.
        let page2 = fetch(&http, &acc, "public", None, page.page.next.as_deref(), 20)
            .await
            .expect("page 2 fetch");
        assert!(!page2.items.is_empty(), "page 2 empty");
    }
}
