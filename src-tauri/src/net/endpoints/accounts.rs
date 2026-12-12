//! Profile, relationships, follow/mute/block.

use crate::api::models::{Account, Relationship};
use crate::auth::store::StoredAccount;
use crate::error::{AppError, AppResult};
use crate::net;

pub async fn verify_credentials(http: &reqwest::Client, acc: &StoredAccount) -> AppResult<Account> {
    net::get_json::<Account>(http, acc, "/api/v1/accounts/verify_credentials", &[]).await
}

pub async fn fetch_account(http: &reqwest::Client, acc: &StoredAccount, id: &str) -> AppResult<Account> {
    net::get_json::<Account>(http, acc, &format!("/api/v1/accounts/{id}"), &[]).await
}

/// Resolve `user@host` into a local Account via search+resolve.
pub async fn resolve_acct(http: &reqwest::Client, acc: &StoredAccount, acct: &str) -> AppResult<Account> {
    let q = acct.trim().trim_start_matches('@').to_string();
    let results = super::search::search(http, acc, &q, Some("account")).await?;
    results
        .accounts
        .into_iter()
        .next()
        .ok_or_else(|| AppError::new("http_404", format!("account {acct} not found")))
}

pub async fn relationships(http: &reqwest::Client, acc: &StoredAccount, ids: &[String]) -> AppResult<Vec<Relationship>> {
    let query: Vec<(&str, String)> = ids.iter().map(|id| ("id[]", id.clone())).collect();
    net::get_json::<Vec<Relationship>>(http, acc, "/api/v1/accounts/relationships", &query).await
}

pub async fn modify(
    http: &reqwest::Client,
    acc: &StoredAccount,
    id: &str,
    action: &str,
) -> AppResult<Relationship> {
    let (path, on) = match action {
        "follow" => (format!("/api/v1/accounts/{id}/follow"), true),
        "unfollow" => (format!("/api/v1/accounts/{id}/follow"), false),
        "mute" => (format!("/api/v1/accounts/{id}/mute"), true),
        "unmute" => (format!("/api/v1/accounts/{id}/mute"), false),
        "block" => (format!("/api/v1/accounts/{id}/block"), true),
        "unblock" => (format!("/api/v1/accounts/{id}/block"), false),
        other => return Err(AppError::new("bad_request", format!("unknown action: {other}"))),
    };
    if on {
        net::send_json::<Relationship>(http, acc, &path, &[]).await
    } else {
        let r = net::delete(http, acc, &path).await?;
        Ok(serde_json::from_str(&r.body)?)
    }
}
