//! Unauthenticated instance probing: nodeinfo + /api/v2/instance (v1 fallback).

use crate::api::models::{Instance, Nodeinfo, NodeinfoIndex};
use crate::error::{AppError, AppResult};

/// Normalize user input like `mastodon.social` or `https://mastodon.social/`
/// into `https://mastodon.social`.
pub fn normalize_instance(input: &str) -> AppResult<String> {
    let input = input.trim().trim_matches('/');
    if input.is_empty() {
        return Err(AppError::oauth("instance address is empty"));
    }
    let with_scheme = if input.starts_with("https://") {
        input.to_string()
    } else if input.starts_with("http://") {
        return Err(AppError::oauth("plaintext http is not allowed, use https"));
    } else {
        format!("https://{input}")
    };
    let parsed = url::Url::parse(&with_scheme)
        .map_err(|e| AppError::oauth(format!("invalid instance address: {e}")))?;
    if parsed.host_str().is_none() {
        return Err(AppError::oauth("invalid instance address: no host"));
    }
    Ok(parsed.origin().ascii_serialization())
}

/// Instance JSON is snake_case; our model is camelCase (see `api::json_case`).
async fn read_instance(r: reqwest::Response) -> AppResult<Instance> {
    let text = r
        .text()
        .await
        .map_err(|e| AppError::new("network", e.to_string()))?;
    serde_json::from_str(&crate::api::json_case::body_to_camel(text))
        .map_err(|e| AppError::new("bad_json", e.to_string()))
}

#[cfg(test)]
mod parse_tests {
    use super::*;
    use crate::api::compat::{Backend, Features, ReactionApi};

    /// `cargo test -- --ignored` — full probe path against the real
    /// mastodon.moscow (Mastodon 5.0.0): v2 endpoint, camelCase conversion,
    /// backend guess, streaming URL extraction.
    #[tokio::test]
    #[ignore = "network"]
    async fn live_probe_mastodon_moscow() {
        let http = reqwest::Client::builder()
            .user_agent(crate::net::user_agent())
            .build()
            .unwrap();
        let (inst, ni) = probe(&http, "https://mastodon.moscow")
            .await
            .expect("probe mastodon.moscow");
        let backend = crate::api::compat::guess_backend(
            ni.as_ref().map(|n| n.software.name.as_str()),
            &inst.version,
        );
        assert_eq!(backend, Backend::Mastodon);
        let v = inst
            .configuration
            .as_ref()
            .and_then(|c| c.api_versions.as_ref())
            .and_then(|a| a.mastodon)
            .or_else(|| inst.api_versions.as_ref().and_then(|a| a.mastodon));
        assert!(v.map(|x| x >= 12).unwrap_or(false), "api version {v:?}");
        let streaming = inst
            .urls
            .as_ref()
            .map(|u| u.streaming_api.clone())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                inst.configuration
                    .as_ref()
                    .and_then(|c| c.urls.as_ref())
                    .map(|u| u.streaming.clone())
                    .filter(|s| !s.is_empty())
            });
        assert_eq!(streaming.as_deref(), Some("wss://mastodon.moscow"));
    }

    #[test]
    fn mastodon_v5_style_instance_json() {
        // Real (trimmed) response from mastodon.moscow, post camelCase
        // conversion: api_versions on the top level, streaming under
        // configuration.urls.
        let body = r#"{
            "title": "Moscow", "version": "5.0.0",
            "apiVersions": { "mastodon": 12 },
            "configuration": { "urls": { "streaming": "wss://mastodon.moscow" } },
            "description": "", "thumbnail": null
        }"#;
        let inst: Instance = serde_json::from_str(&crate::api::json_case::body_to_camel(body.into())).unwrap();
        let v = inst
            .configuration
            .as_ref()
            .and_then(|c| c.api_versions.as_ref())
            .and_then(|a| a.mastodon)
            .or_else(|| inst.api_versions.as_ref().and_then(|a| a.mastodon));
        assert_eq!(v, Some(12));
        let streaming = inst
            .urls
            .as_ref()
            .map(|u| u.streaming_api.clone())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                inst.configuration
                    .as_ref()
                    .and_then(|c| c.urls.as_ref())
                    .map(|u| u.streaming.clone())
                    .filter(|s| !s.is_empty())
            });
        assert_eq!(streaming.as_deref(), Some("wss://mastodon.moscow"));
        let f = Features::detect(Backend::Mastodon, v, &inst.version);
        assert_eq!(f.reaction_api(), ReactionApi::StatusesReact);
        assert!(f.quote_posting);
    }
}

pub async fn probe(http: &reqwest::Client, base: &str) -> AppResult<(Instance, Option<Nodeinfo>)> {
    let nodeinfo = match http.get(format!("{base}/.well-known/nodeinfo")).send().await {
        Ok(r) if r.status().is_success() => {
            let idx: NodeinfoIndex = r.json().await.unwrap_or_default();
            let href = idx
                .links
                .iter()
                .find(|l| l.rel.contains("nodeinfo") && l.rel.contains("2.0"))
                .or_else(|| idx.links.iter().find(|l| l.rel.contains("nodeinfo")))
                .map(|l| l.href.clone());
            match href {
                Some(href) => match http.get(href).send().await {
                    Ok(r) if r.status().is_success() => r.json::<Nodeinfo>().await.ok(),
                    _ => None,
                },
                None => None,
            }
        }
        _ => None,
    };

    let instance = match http.get(format!("{base}/api/v2/instance")).send().await {
        Ok(r) if r.status().is_success() => read_instance(r).await?,
        Ok(r) if r.status().as_u16() == 404 => {
            let r = http
                .get(format!("{base}/api/v1/instance"))
                .send()
                .await
                .map_err(|e| AppError::new("network", e.to_string()))?;
            if !r.status().is_success() {
                return Err(AppError::new(
                    "instance_unreachable",
                    format!("instance is not a Mastodon-compatible server (HTTP {})", r.status().as_u16()),
                ));
            }
            read_instance(r).await?
        }
        _ => {
            return Err(AppError::new(
                "instance_unreachable",
                "not a Mastodon-compatible instance (no /api/v2/instance)",
            ))
        }
    };
    if instance.version.is_empty() {
        return Err(AppError::new("instance_unreachable", "instance reported no version"));
    }
    Ok((instance, nodeinfo))
}
