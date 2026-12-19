//! Thin `#[tauri::command]` facades grouped by API domain (see ARCHITECTURE.md
//! §3.2: business logic lives in `net::endpoints`, never here).

pub mod accounts;
pub mod media;
pub mod notifications;
pub mod search;
pub mod settings;
pub mod statuses;
pub mod streams;
pub mod timelines;
pub mod ui;

use crate::auth::store::StoredAccount;
use crate::error::AppResult;
use crate::state::AppState;

pub(crate) fn active_account(state: &AppState) -> AppResult<StoredAccount> {
    let guard = state.accounts.lock().unwrap();
    guard.active_account().cloned()
}

pub(crate) fn page_size(state: &AppState) -> u32 {
    state.settings.lock().unwrap().timeline_page_size
}
