use serde::{Deserialize, Serialize};

/// `GET /api/v1/accounts/...` entity — the Mastodon Account object.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub username: String,
    pub acct: String,
    pub display_name: String,
    pub note: String,
    pub url: String,
    pub avatar: String,
    pub avatar_static: String,
    pub header: String,
    pub header_static: String,
    pub locked: bool,
    pub bot: bool,
    pub discoverable: Option<bool>,
    pub group: bool,
    pub noindex: Option<bool>,
    pub emojis: Vec<Emoji>,
    pub fields: Vec<AccountField>,
    pub followers_count: u64,
    pub following_count: u64,
    pub statuses_count: u64,
    pub last_status_at: Option<String>,
    pub created_at: String,
    pub moved: Option<Box<Account>>,
}

impl Account {
    /// "user@host" (M5: composer autocomplete).
    #[allow(dead_code)]
    pub fn full_handle(&self) -> String {
        if self.acct.contains('@') {
            format!("@{}", self.acct)
        } else {
            format!("@{}", self.acct)
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AccountField {
    pub name: String,
    pub value: String,
    pub verified_at: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Emoji {
    pub shortcode: String,
    pub url: String,
    pub static_url: String,
    pub visible_in_picker: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Relationship {
    pub id: String,
    pub following: bool,
    pub followed_by: bool,
    pub showing_reblogs: bool,
    pub notifying: bool,
    pub languages: Option<Vec<String>>,
    pub blocked_by: bool,
    pub blocking: bool,
    pub muting: bool,
    pub muting_notifications: bool,
    pub requested: bool,
    pub domain_blocking: bool,
    pub endorsed: bool,
    pub note: String,
}

/// M5+: composer autocomplete (`GET /api/v1/familiar_followers`).
#[allow(dead_code)]
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct FamiliarFollowers {
    pub id: String,
    pub accounts: Vec<Account>,
}
