//! ipc: statuses — read threads, create/edit/delete, toggles, reactions, polls.

use tauri::State;

use crate::api::models::{NewStatus, Poll, Status};
use crate::error::AppResult;
use crate::net::endpoints::statuses;
use crate::state::AppState;

#[tauri::command]
pub async fn status_fetch(state: State<'_, AppState>, id: String) -> AppResult<statuses::ThreadData> {
    let acc = super::active_account(&state)?;
    statuses::fetch_thread(&state.http, &acc, &id).await
}

#[tauri::command]
pub async fn status_create(
    state: State<'_, AppState>,
    params: NewStatus,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::create(&state.http, &acc, &params).await
}

#[tauri::command]
pub async fn status_update(
    state: State<'_, AppState>,
    id: String,
    params: NewStatus,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::update(&state.http, &acc, &id, &params).await
}

#[tauri::command]
pub async fn status_delete(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let acc = super::active_account(&state)?;
    statuses::remove(&state.http, &acc, &id).await
}

#[tauri::command]
pub async fn status_favourite(
    state: State<'_, AppState>,
    id: String,
    on: bool,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::set_favourite(&state.http, &acc, &id, on).await
}

#[tauri::command]
pub async fn status_reblog(state: State<'_, AppState>, id: String, on: bool) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::set_reblog(&state.http, &acc, &id, on).await
}

#[tauri::command]
pub async fn status_bookmark(
    state: State<'_, AppState>,
    id: String,
    on: bool,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::set_bookmark(&state.http, &acc, &id, on).await
}

#[tauri::command]
pub async fn status_mute_conversation(
    state: State<'_, AppState>,
    id: String,
    on: bool,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    statuses::set_mute_conversation(&state.http, &acc, &id, on).await
}

#[tauri::command]
pub async fn status_react(
    state: State<'_, AppState>,
    id: String,
    name: String,
    on: bool,
) -> AppResult<Status> {
    let acc = super::active_account(&state)?;
    let style = acc.features.reaction_api();
    statuses::react(&state.http, &acc, &id, &name, style, on).await
}

#[tauri::command]
pub async fn poll_vote(
    state: State<'_, AppState>,
    poll_id: String,
    choices: Vec<i64>,
) -> AppResult<Poll> {
    let acc = super::active_account(&state)?;
    statuses::vote_poll(&state.http, &acc, &poll_id, &choices).await
}
