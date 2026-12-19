use serde::{Deserialize, Serialize};
use super::account::{Account, Emoji};

/// `GET /api/v1/timelines/...` entity — the Mastodon Status object.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Status {
    pub id: String,
    pub uri: String,
    pub created_at: String,
    pub edited_at: Option<String>,
    pub content: String,
    pub visibility: String,
    pub sensitive: bool,
    pub spoiler_text: String,
    pub language: Option<String>,
    pub url: Option<String>,
    pub in_reply_to_id: Option<String>,
    pub in_reply_to_account_id: Option<String>,
    pub account: Option<Account>,
    pub reblog: Option<Box<Status>>,
    pub replies_count: u64,
    pub reblogs_count: u64,
    pub favourites_count: u64,
    pub reblogged: bool,
    pub favourited: bool,
    pub bookmarked: bool,
    pub muted: bool,
    pub pinned: bool,
    pub media_attachments: Vec<Attachment>,
    pub mentions: Vec<Mention>,
    pub tags: Vec<HashTag>,
    pub emojis: Vec<Emoji>,
    pub poll: Option<Poll>,
    pub card: Option<PreviewCard>,
    pub application: Option<StatusApplication>,
    /// Mastodon 4.4+ reactions.
    pub emoji_reactions: Vec<Reaction>,
    /// Pleroma/Akkoma payload (`pleroma.emoji_reactions`).
    pub pleroma: Option<PleromaStatus>,
    /// Legacy Glitch reactions.
    pub reactions: Vec<Reaction>,
}

impl Status {
    /// The status being displayed: for a boost this is the reblogged one.
    #[allow(dead_code)]
    pub fn formal(&self) -> &Status {
        match self.reblog.as_deref() {
            Some(r) => r,
            None => self,
        }
    }

    /// Reactions from whichever backend is answering.
    /// Only `api/compat.rs` may branch on backend.
    #[allow(dead_code)]
    pub fn all_reactions(&self) -> &[Reaction] {
        if !self.emoji_reactions.is_empty() {
            return &self.emoji_reactions;
        }
        if let Some(p) = &self.pleroma {
            if !p.emoji_reactions.is_empty() {
                return &p.emoji_reactions;
            }
        }
        &self.reactions
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PleromaStatus {
    pub content: String,
    pub emoji_reactions: Vec<Reaction>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Reaction {
    pub name: String,
    pub count: u64,
    pub me: bool,
    pub url: Option<String>,
    pub static_url: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct StatusApplication {
    pub name: Option<String>,
    pub website: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    /// Mastodon calls this `type`; we keep `kind` for the frontend.
    #[serde(rename = "kind", alias = "type")]
    pub kind: String, // image | video | gifv | audio | unknown
    pub url: String,
    pub preview_url: String,
    pub remote_url: Option<String>,
    pub description: Option<String>,
    pub blurhash: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Mention {
    pub id: String,
    pub username: String,
    pub acct: String,
    pub url: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct HashTag {
    pub name: String,
    pub url: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Poll {
    pub id: String,
    pub expires_at: Option<String>,
    pub expired: bool,
    pub multiple: bool,
    pub votes_count: u64,
    pub voters_count: Option<u64>,
    pub voted: bool,
    pub own_votes: Vec<i64>,
    pub options: Vec<PollOption>,
    pub emojis: Vec<Emoji>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PollOption {
    pub title: String,
    pub votes_count: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PreviewCard {
    pub url: String,
    pub title: String,
    pub description: String,
    /// Mastodon calls this `type`.
    #[serde(rename = "kind", alias = "type")]
    pub kind: String, // link | photo | video | rich
    pub provider_name: String,
    pub provider_url: String,
    pub author_name: String,
    pub image: Option<String>,
    pub blurhash: Option<String>,
}

/// Response of `GET /api/v1/statuses/{id}/context`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Context {
    pub ancestors: Vec<Status>,
    pub descendants: Vec<Status>,
}

/// Parameters accepted by `status_create` / `status_update` commands.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct NewStatus {
    pub status: String,
    pub spoiler_text: Option<String>,
    pub visibility: Option<String>,
    pub in_reply_to_id: Option<String>,
    pub language: Option<String>,
    /// Ids of already-uploaded attachments (`POST /api/v1/media`).
    pub media_ids: Option<Vec<String>>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_status_accepts_camel_case_media_ids() {
        let ns: NewStatus = serde_json::from_str(
            r#"{ "status": "hi", "mediaIds": ["1", "2"] }"#,
        )
        .expect("parses");
        assert_eq!(ns.media_ids.unwrap(), vec!["1".to_string(), "2".to_string()]);
    }

    #[test]
    fn new_status_media_ids_optional() {
        let ns: NewStatus =
            serde_json::from_str(r#"{ "status": "hi" }"#).expect("parses");
        assert!(ns.media_ids.is_none());
    }
}
