//! Backend detection and feature compatibility. This is the ONLY module
//! allowed to branch on which Fediverse software the instance runs —
//! endpoints and the frontend stay backend-agnostic: feature flags and
//! compat getters are exposed from this module only.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Backend {
    Mastodon,
    Glitch,
    Hometown,
    Pleroma,
    Akkoma,
    Iceshrimp,
    Gotosocial,
    Unknown,
}

impl Backend {
    pub fn as_str(&self) -> &'static str {
        match self {
            Backend::Mastodon => "mastodon",
            Backend::Glitch => "glitch",
            Backend::Hometown => "hometown",
            Backend::Pleroma => "pleroma",
            Backend::Akkoma => "akkoma",
            Backend::Iceshrimp => "iceshrimp",
            Backend::Gotosocial => "gotosocial",
            Backend::Unknown => "unknown",
        }
    }
}

impl std::str::FromStr for Backend {
    type Err = ();
    fn from_str(s: &str) -> Result<Self, ()> {
        match s {
            "mastodon" => Ok(Backend::Mastodon),
            "glitch" => Ok(Backend::Glitch),
            "hometown" => Ok(Backend::Hometown),
            "pleroma" => Ok(Backend::Pleroma),
            "akkoma" => Ok(Backend::Akkoma),
            "iceshrimp" => Ok(Backend::Iceshrimp),
            "gotosocial" => Ok(Backend::Gotosocial),
            _ => Ok(Backend::Unknown),
        }
    }
}

/// Which reaction endpoint the instance understands
/// (`PUT /pleroma/.../reactions` vs `POST /statuses/.../react`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReactionApi {
    None,
    /// Mastodon 4.4+ / Glitch: `POST|DELETE /api/v1/statuses/{id}/react(/{name})`
    StatusesReact,
    /// Pleroma/Akkoma: `PUT|DELETE /api/v1/pleroma/statuses/{id}/reactions/{name}`
    PleromaReactions,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Features {
    pub quote_posting: bool,
    pub emoji_reactions: ReactionStyle,
    pub group_notifications: bool,
    pub local_only: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReactionStyle {
    None,
    StatusesReact,
    PleromaReactions,
}

impl Features {
    pub fn detect(backend: Backend, mastodon_api_version: Option<u32>, version_str: &str) -> Self {
        let v = mastodon_api_version.unwrap_or(0);
        let pleroma_like = matches!(backend, Backend::Pleroma | Backend::Akkoma);
        Self {
            quote_posting: v >= 7
                || pleroma_like
                || version_str.contains("+glitch")
                || backend == Backend::Glitch,
            emoji_reactions: if v >= 5 {
                ReactionStyle::StatusesReact
            } else if pleroma_like {
                ReactionStyle::PleromaReactions
            } else if version_str.contains("+glitch") || backend == Backend::Glitch {
                ReactionStyle::StatusesReact
            } else {
                ReactionStyle::None
            },
            group_notifications: v >= 2,
            local_only: pleroma_like || backend == Backend::Iceshrimp,
        }
    }

    pub fn reaction_api(&self) -> ReactionApi {
        match self.emoji_reactions {
            ReactionStyle::None => ReactionApi::None,
            ReactionStyle::StatusesReact => ReactionApi::StatusesReact,
            ReactionStyle::PleromaReactions => ReactionApi::PleromaReactions,
        }
    }
}

/// Detect the backend from nodeinfo software name + `/api/v1/instance`
/// version string — mapped to a backend family + feature set.
pub fn guess_backend(nodeinfo_name: Option<&str>, version_str: &str) -> Backend {
    if let Some(n) = nodeinfo_name {
        match n.to_ascii_lowercase().as_str() {
            "pleroma" => return Backend::Pleroma,
            "akkoma" => return Backend::Akkoma,
            "iceshrimp" | "iceshrimp.net" => return Backend::Iceshrimp,
            "gotosocial" => return Backend::Gotosocial,
            _ => {}
        }
    }
    // Mastodon forks advertise themselves in the version string.
    if version_str.contains("Pleroma") {
        Backend::Pleroma
    } else if version_str.contains("Akkoma") {
        Backend::Akkoma
    } else if version_str.contains("Iceshrimp") {
        Backend::Iceshrimp
    } else if version_str.contains("Gotosocial") || version_str.contains("gotosocial") {
        Backend::Gotosocial
    } else if version_str.contains("+glitch") {
        Backend::Glitch
    } else if version_str.contains("+hometown") {
        Backend::Hometown
    } else {
        Backend::Mastodon
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_strings() {
        assert_eq!(guess_backend(None, "4.2.8"), Backend::Mastodon);
        assert_eq!(guess_backend(None, "4.1.0 (compatible; Pleroma 2.7.2)"), Backend::Pleroma);
        assert_eq!(guess_backend(None, "4.0.2 +glitch"), Backend::Glitch);
        assert_eq!(guess_backend(Some("akkoma"), "2.7.2"), Backend::Akkoma);
        assert_eq!(guess_backend(Some("Iceshrimp.NET"), "0.11"), Backend::Iceshrimp);
    }

    #[test]
    fn features_from_api_versions() {
        let f = Features::detect(Backend::Mastodon, Some(7), "4.3.0");
        assert!(f.quote_posting);
        assert_eq!(f.emoji_reactions, ReactionStyle::StatusesReact);
        let p = Features::detect(Backend::Pleroma, None, "2.7.2");
        assert_eq!(p.reaction_api(), ReactionApi::PleromaReactions);
    }
}
