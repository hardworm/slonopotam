//! ipc: streams — subscribe/unsubscribe Mastodon streaming topics.
//! Events arrive as `stream-event` Tauri events (see `events.rs`).

use tauri::{State, AppHandle};

use crate::state::AppState;
use crate::streams::hub;

#[tauri::command]
pub async fn streams_subscribe(
    app: AppHandle,
    state: State<'_, AppState>,
    topic: String,
) -> Result<(), String> {
    let account = match super::active_account(&state) {
        Ok(a) => a,
        Err(e) => return Err(e.message),
    };
    let mut registry = state.streams.lock().await;
    hub::subscribe(app, &mut registry, &account, topic);
    Ok(())
}

#[tauri::command]
pub async fn streams_unsubscribe(state: State<'_, AppState>, topic: String) -> Result<(), String> {
    let mut registry = state.streams.lock().await;
    hub::unsubscribe(&mut registry, &topic);
    Ok(())
}

pub(crate) async fn reset_all(state: &AppState) {
    let mut registry = state.streams.lock().await;
    hub::drop_all(&mut registry);
    // The permanent bg subscription died with them; `bg::sync` re-establishes
    // it for the (new) active account.
    *state.bg_held.lock().unwrap() = false;
}
