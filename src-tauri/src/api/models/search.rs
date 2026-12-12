use serde::{Deserialize, Serialize};
use super::account::Account;
use super::status::{HashTag, Status};

/// `GET /api/v2/search` response.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct SearchResults {
    pub accounts: Vec<Account>,
    pub statuses: Vec<Status>,
    pub hashtags: Vec<HashTag>,
}
