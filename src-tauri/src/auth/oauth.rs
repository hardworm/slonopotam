//! OAuth2 authorization_code flow behind the new-account dialog:
//! `POST /api/v1/apps` -> open authorize page in the browser -> user pastes
//! the code -> `POST /oauth/token` -> `verify_credentials`.

use std::collections::HashMap;

use crate::api::compat::{guess_backend, Backend, Features};
use crate::api::models::Account;
use crate::auth::store::StoredAccount;
use crate::error::{AppError, AppResult};

pub const REDIRECT_URI: &str = "urn:ietf:wg:oauth:2.0:oob"; // manual copy-paste code, no redirect handler
pub const SCOPES: &str = "read write follow push";

/// Server-side state between `accounts_add_begin` and `accounts_add_finish`.
#[derive(Debug, Clone)]
pub struct Pending {
    pub base: String,
    pub client_id: String,
    pub client_secret: String,
    pub backend: Backend,
    pub features: Features,
    pub streaming_url: Option<String>,
}

pub struct BeginResult {
    pub session_id: String,
    pub authorize_url: String,
    pub instance_title: String,
    pub instance_version: String,
    pub backend: &'static str,
}

pub async fn begin(http: &reqwest::Client, instance_input: &str) -> AppResult<(Pending, BeginResult)> {
    let base = crate::net::endpoints::instance::normalize_instance(instance_input)?;
    let (instance, nodeinfo) = crate::net::endpoints::instance::probe(http, &base).await?;

    let backend = guess_backend(
        nodeinfo.as_ref().map(|n| n.software.name.as_str()),
        &instance.version,
    );
    let api_version = instance
        .configuration
        .as_ref()
        .and_then(|c| c.api_versions.as_ref())
        .and_then(|v| v.mastodon)
        // Mastodon 5.x puts api_versions on the top level.
        .or_else(|| instance.api_versions.as_ref().and_then(|v| v.mastodon));
    let features = Features::detect(backend, api_version, &instance.version);
    // streaming: 4.x top-level `urls.streamingApi`, 5.x `configuration.urls.streaming`.
    let streaming_url = instance
        .urls
        .as_ref()
        .map(|u| u.streaming_api.clone())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            instance
                .configuration
                .as_ref()
                .and_then(|c| c.urls.as_ref())
                .map(|u| u.streaming.clone())
                .filter(|s| !s.is_empty())
        });

    let resp = http
        .post(format!("{base}/api/v1/apps"))
        .form(&[
            ("client_name", "Slonopotam"),
            ("redirect_uris", REDIRECT_URI),
            ("scopes", SCOPES),
            ("website", "https://slonopotam.app"),
        ])
        .send()
        .await?;
    let status = resp.status();
    let body = resp.text().await?;
    if !status.is_success() {
        return Err(AppError::http(status.as_u16(), &body));
    }
    let app: serde_json::Value = serde_json::from_str(&body)?;
    let client_id = app["client_id"]
        .as_str()
        .ok_or_else(|| AppError::oauth("instance did not return client_id"))?
        .to_string();
    let client_secret = app["client_secret"]
        .as_str()
        .ok_or_else(|| AppError::oauth("instance did not return client_secret"))?
        .to_string();

    let authorize_url = format!(
        "{base}/oauth/authorize?client_id={}&redirect_uri={}&response_type=code&scope={}",
        url::form_urlencoded::byte_serialize(client_id.as_bytes()).collect::<String>(),
        url::form_urlencoded::byte_serialize(REDIRECT_URI.as_bytes()).collect::<String>(),
        url::form_urlencoded::byte_serialize(SCOPES.as_bytes()).collect::<String>(),
    );

    let session_id = uuid::Uuid::new_v4().to_string();
    let pending = Pending {
        base,
        client_id,
        client_secret,
        backend,
        features,
        streaming_url,
    };
    Ok((
        pending,
        BeginResult {
            session_id,
            authorize_url,
            instance_title: instance.title.clone(),
            instance_version: instance.version.clone(),
            backend: backend.as_str(),
        },
    ))
}

pub async fn finish(
    http: &reqwest::Client,
    pending: &Pending,
    code: &str,
) -> AppResult<StoredAccount> {
    let resp = http
        .post(format!("{}/oauth/token", pending.base))
        .form(&[
            ("client_id", pending.client_id.as_str()),
            ("client_secret", pending.client_secret.as_str()),
            ("grant_type", "authorization_code"),
            ("redirect_uri", REDIRECT_URI),
            ("scope", SCOPES),
            ("code", code.trim()),
        ])
        .send()
        .await?;
    let status = resp.status();
    let body = resp.text().await?;
    if !status.is_success() {
        return Err(AppError::http(status.as_u16(), &body));
    }
    let token: serde_json::Value = serde_json::from_str(&body)?;
    let access_token = token["access_token"]
        .as_str()
        .ok_or_else(|| AppError::oauth("instance did not return access_token"))?
        .to_string();

    let profile: Account = crate::net::endpoints::accounts::verify_credentials(
        http,
        &StoredAccount {
            uuid: String::new(),
            instance: pending.base.clone(),
            backend: pending.backend,
            features: pending.features,
            streaming_url: pending.streaming_url.clone(),
            client_id: pending.client_id.clone(),
            client_secret: pending.client_secret.clone(),
            access_token: access_token.clone(),
            profile: Account::default(),
        },
    )
    .await?;

    Ok(StoredAccount {
        uuid: uuid::Uuid::new_v4().to_string(),
        instance: pending.base.clone(),
        backend: pending.backend,
        features: pending.features,
        streaming_url: pending.streaming_url.clone(),
        client_id: pending.client_id.clone(),
        client_secret: pending.client_secret.clone(),
        access_token,
        profile,
    })
}

/// Revoke on account removal (best-effort).
pub async fn revoke(http: &reqwest::Client, acc: &StoredAccount) {
    let _ = http
        .post(format!("{}/oauth/revoke", acc.instance))
        .form(&[
            ("client_id", acc.client_id.as_str()),
            ("client_secret", acc.client_secret.as_str()),
            ("token", acc.access_token.as_str()),
        ])
        .send()
        .await;
}

pub type PendingSessions = HashMap<String, Pending>;
