//! `GET /api/v2/search` (falls back to v1 on servers that lack it).

use crate::api::models::SearchResults;
use crate::auth::store::StoredAccount;
use crate::error::AppResult;
use crate::net;

pub async fn search(
    http: &reqwest::Client,
    acc: &StoredAccount,
    q: &str,
    kind: Option<&str>,
) -> AppResult<SearchResults> {
    let mut query: Vec<(&str, String)> = vec![("q", q.to_string()), ("resolve", "true".into())];
    if let Some(k) = kind {
        query.push(("type", k.to_string()));
    }
    match net::get_json::<SearchResults>(http, acc, "/api/v2/search", &query).await {
        Ok(r) => Ok(r),
        Err(e) if e.code == "http_404" => {
            net::get_json::<SearchResults>(http, acc, "/api/v1/search", &query).await
        }
        Err(e) => Err(e),
    }
}
