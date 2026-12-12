use serde::{Deserialize, Serialize};
use super::account::Account;
use super::status::Status;

/// `GET /api/v1/notifications` entity (v1; grouped v2 comes in M3+).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Notification {
    pub id: String,
    pub account: Account,
    pub notification_type: String,
    pub created_at: String,
    pub status: Option<Status>,
}
