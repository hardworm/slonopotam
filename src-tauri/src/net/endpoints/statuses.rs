//! `POST /api/v1/statuses` and all status-level interactions.
//! Reaction endpoint routing lives here but consults `api::compat` only.

use serde::Serialize;

use crate::api::compat::ReactionApi;
use crate::api::models::{Context, NewStatus, Poll, Status};
use crate::auth::store::StoredAccount;
use crate::error::{AppError, AppResult};
use crate::net;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThreadData {
    pub ancestors: Vec<Status>,
    pub status: Status,
    pub descendants: Vec<Status>,
}

pub async fn fetch_thread(http: &reqwest::Client, acc: &StoredAccount, id: &str) -> AppResult<ThreadData> {
    let status_path = format!("/api/v1/statuses/{id}");
    let context_path = format!("/api/v1/statuses/{id}/context");
    let (status, ctx) = futures_util::try_join!(
        net::get_json::<Status>(http, acc, &status_path, &[]),
        net::get_json::<Context>(http, acc, &context_path, &[]),
    )?;
    Ok(ThreadData {
        ancestors: ctx.ancestors,
        status,
        descendants: ctx.descendants,
    })
}

pub async fn create(http: &reqwest::Client, acc: &StoredAccount, params: &NewStatus) -> AppResult<Status> {
    let mut form: Vec<(&str, String)> = vec![("status", params.status.clone())];
    if let Some(s) = params.spoiler_text.as_deref().filter(|s| !s.is_empty()) {
        form.push(("spoiler_text", s.to_string()));
    }
    form.push((
        "visibility",
        params.visibility.clone().unwrap_or_else(|| "public".into()),
    ));
    if let Some(r) = &params.in_reply_to_id {
        form.push(("in_reply_to_id", r.clone()));
    }
    if let Some(l) = params.language.as_deref().filter(|l| !l.is_empty()) {
        form.push(("language", l.to_string()));
    }
    // Attachments uploaded earlier via `POST /api/v1/media`.
    if let Some(ids) = &params.media_ids {
        for id in ids {
            form.push(("media_ids[]", id.clone()));
        }
    }
    net::send_json::<Status>(http, acc, "/api/v1/statuses", &form).await
}

pub async fn update(http: &reqwest::Client, acc: &StoredAccount, id: &str, params: &NewStatus) -> AppResult<Status> {
    let mut form: Vec<(&str, String)> = vec![("status", params.status.clone())];
    if let Some(s) = &params.spoiler_text {
        form.push(("spoiler_text", s.clone()));
    }
    let resp = net::put(http, acc, &format!("/api/v1/statuses/{id}"), &form).await?;
    Ok(serde_json::from_str(&resp.body)?)
}

pub async fn remove(http: &reqwest::Client, acc: &StoredAccount, id: &str) -> AppResult<()> {
    net::delete(http, acc, &format!("/api/v1/statuses/{id}")).await?;
    Ok(())
}

async fn toggle(
    http: &reqwest::Client,
    acc: &StoredAccount,
    id: &str,
    on_path: &str,
    off_path: &str,
    on: bool,
) -> AppResult<Status> {
    let path = if on { on_path } else { off_path };
    net::send_json::<Status>(http, acc, &format!("/api/v1/statuses/{id}{path}"), &[]).await
}

pub async fn set_favourite(http: &reqwest::Client, acc: &StoredAccount, id: &str, on: bool) -> AppResult<Status> {
    toggle(http, acc, id, "/favourite", "/unfavourite", on).await
}

pub async fn set_reblog(http: &reqwest::Client, acc: &StoredAccount, id: &str, on: bool) -> AppResult<Status> {
    toggle(http, acc, id, "/reblog", "/unreblog", on).await
}

pub async fn set_bookmark(http: &reqwest::Client, acc: &StoredAccount, id: &str, on: bool) -> AppResult<Status> {
    toggle(http, acc, id, "/bookmark", "/unbookmark", on).await
}

pub async fn set_mute_conversation(
    http: &reqwest::Client,
    acc: &StoredAccount,
    id: &str,
    on: bool,
) -> AppResult<Status> {
    toggle(http, acc, id, "/mute", "/unmute", on).await
}

pub async fn react(
    http: &reqwest::Client,
    acc: &StoredAccount,
    id: &str,
    shortcode: &str,
    style: ReactionApi,
    on: bool,
) -> AppResult<Status> {
    let enc: String = url::form_urlencoded::byte_serialize(shortcode.as_bytes()).collect();
    let (method_path, on) = match style {
        ReactionApi::None => {
            return Err(AppError::new("unsupported", "reactions are not supported by this instance"))
        }
        ReactionApi::StatusesReact => (
            if on { format!("/react/{enc}") } else { format!("/unreact/{enc}") },
            on,
        ),
        ReactionApi::PleromaReactions => (
            format!("/api/v1/pleroma/statuses/{id}/reactions/{enc}"),
            on,
        ),
    };
    let full = if style == ReactionApi::StatusesReact {
        format!("/api/v1/statuses/{id}{method_path}")
    } else {
        method_path
    };
    if on {
        net::send_json::<Status>(http, acc, &full, &[]).await
    } else {
        let r = net::delete(http, acc, &full).await?;
        Ok(serde_json::from_str(&r.body)?)
    }
}

pub async fn vote_poll(http: &reqwest::Client, acc: &StoredAccount, poll_id: &str, choices: &[i64]) -> AppResult<Poll> {
    let form: Vec<(&str, String)> = choices.iter().map(|c| ("choices[]", c.to_string())).collect();
    net::send_json::<Poll>(http, acc, &format!("/api/v1/polls/{poll_id}/votes"), &form).await
}
