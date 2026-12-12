//! Thin reqwest helpers shared by all endpoint modules: Bearer auth,
//! typed errors, Link-header extraction.

pub mod endpoints;

use crate::api::pagination::{parse_link, Page};
use crate::auth::store::StoredAccount;
use crate::error::{AppError, AppResult};

pub fn user_agent() -> String {
    format!("Slonopotam/{}", env!("CARGO_PKG_VERSION"))
}

/// Absolute URL for a relative API path against the account's instance.
pub fn url_for(acc: &StoredAccount, path: &str) -> String {
    if path.starts_with("http://") || path.starts_with("https://") {
        path.to_string()
    } else {
        format!("{}{}", acc.instance.trim_end_matches('/'), path)
    }
}

pub struct ApiResponse {
    pub body: String,
    pub page: Page,
}

pub async fn get(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    query: &[(&str, String)],
) -> AppResult<ApiResponse> {
    send(http, reqwest::Method::GET, acc, path, query, None, None).await
}

pub async fn post(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    form: &[(&str, String)],
) -> AppResult<ApiResponse> {
    send(http, reqwest::Method::POST, acc, path, &[], Some(form), None).await
}

pub async fn post_json(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    json: serde_json::Value,
) -> AppResult<ApiResponse> {
    send(http, reqwest::Method::POST, acc, path, &[], None, Some(json)).await
}

pub async fn put(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    form: &[(&str, String)],
) -> AppResult<ApiResponse> {
    send(http, reqwest::Method::PUT, acc, path, &[], Some(form), None).await
}

pub async fn delete(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
) -> AppResult<ApiResponse> {
    send(http, reqwest::Method::DELETE, acc, path, &[], None, None).await
}

async fn send(
    http: &reqwest::Client,
    method: reqwest::Method,
    acc: &StoredAccount,
    path: &str,
    query: &[(&str, String)],
    form: Option<&[(&str, String)]>,
    json: Option<serde_json::Value>,
) -> AppResult<ApiResponse> {
    let url = url_for(acc, path);
    let mut req = http
        .request(method, &url)
        .header("Authorization", format!("Bearer {}", acc.access_token));
    if !query.is_empty() {
        req = req.query(query);
    }
    if let Some(form) = form {
        req = req.form(form);
    }
    if let Some(json) = json {
        req = req.json(&json);
    }
    let resp = req.send().await?;
    let status = resp.status();
    let headers = resp.headers().clone();
    let body = resp.text().await?;
    if !status.is_success() {
        return Err(AppError::http(status.as_u16(), &body));
    }
    // Instances return snake_case; models/frontend are camelCase.
    let body = crate::api::json_case::body_to_camel(body);
    let page = parse_link(headers.get("link").and_then(|v| v.to_str().ok()));
    Ok(ApiResponse { body, page })
}

/// GET returning deserialized JSON.
pub async fn get_json<T: serde::de::DeserializeOwned>(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    query: &[(&str, String)],
) -> AppResult<T> {
    let r = get(http, acc, path, query).await?;
    Ok(serde_json::from_str(&r.body)?)
}

/// GET returning (deserialized JSON, pagination links).
pub async fn get_json_page<T: serde::de::DeserializeOwned>(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    query: &[(&str, String)],
) -> AppResult<(T, Page)> {
    let r = get(http, acc, path, query).await?;
    Ok((serde_json::from_str(&r.body)?, r.page))
}

/// POST/DELETE returning deserialized JSON.
pub async fn send_json<T: serde::de::DeserializeOwned>(
    http: &reqwest::Client,
    acc: &StoredAccount,
    path: &str,
    form: &[(&str, String)],
) -> AppResult<T> {
    let r = post(http, acc, path, form).await?;
    Ok(serde_json::from_str(&r.body)?)
}
