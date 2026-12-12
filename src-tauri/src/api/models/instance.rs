use serde::{Deserialize, Serialize};

/// Lenient view over `/api/v2/instance` (fallback `/api/v1/instance`).
/// Compat/feature getters normalized from various backends — only `api/compat.rs` reads
/// the version string.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Instance {
    pub title: String,
    pub description: String,
    pub version: String,
    pub urls: Option<InstanceUrls>,
    pub configuration: Option<InstanceConfiguration>,
    /// Mastodon 5.x moved these to the top level.
    pub api_versions: Option<ApiVersions>,
    /// Mastodon v1 field, kept for fallback parsing.
    pub apis: Option<serde_json::Value>,
    pub thumbnail: Option<serde_json::Value>,
    pub contact_account: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct InstanceUrls {
    pub streaming_api: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct InstanceConfiguration {
    pub api_versions: Option<ApiVersions>,
    /// Mastodon 5.x exposes `urls.streaming` here.
    pub urls: Option<InstanceConfigUrls>,
    pub statuses: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct InstanceConfigUrls {
    pub streaming: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ApiVersions {
    pub mastodon: Option<u32>,
}

/// `/.well-known/nodeinfo` + the nodeinfo document itself.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct NodeinfoIndex {
    pub links: Vec<NodeinfoLink>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct NodeinfoLink {
    pub rel: String,
    pub href: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Nodeinfo {
    pub software: NodeinfoSoftware,
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct NodeinfoSoftware {
    pub name: String,
    pub version: String,
}

/// Payload returned to the frontend for an added/known account.
/// Never contains client_secret / access_token — those stay in Rust.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountPublic {
    pub uuid: String,
    pub instance: String,
    pub backend: String,
    pub profile: super::account::Account,
}
