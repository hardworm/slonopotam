//! ipc: notifications.

use serde::Serialize;
use tauri::State;

use crate::api::models::Notification;
use crate::api::pagination::Page;
use crate::error::AppResult;
use crate::net::endpoints::notifications;
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationsPage {
    pub items: Vec<Notification>,
    pub page: Page,
}

#[tauri::command]
pub async fn notifications_fetch(
    state: State<'_, AppState>,
    url: Option<String>,
) -> AppResult<NotificationsPage> {
    let acc = super::active_account(&state)?;
    let limit = super::page_size(&state);
    let (items, page) = notifications::list(&state.http, &acc, url.as_deref(), limit).await?;
    Ok(NotificationsPage { items, page })
}

#[tauri::command]
pub async fn notifications_mark_read(
    state: State<'_, AppState>,
    last_read_id: String,
) -> AppResult<()> {
    let acc = super::active_account(&state)?;
    notifications::mark_read(&state.http, &acc, acc.backend, &last_read_id).await
}
