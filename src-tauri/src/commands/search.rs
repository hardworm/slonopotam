//! ipc: search.

use tauri::State;

use crate::api::models::SearchResults;
use crate::error::AppResult;
use crate::net::endpoints::search;
use crate::state::AppState;

#[tauri::command]
pub async fn search_all(state: State<'_, AppState>, q: String) -> AppResult<SearchResults> {
    let acc = super::active_account(&state)?;
    search::search(&state.http, &acc, &q, None).await
}
