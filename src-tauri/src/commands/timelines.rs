//! ipc: timelines — all list endpoints with Link-header pagination.

use tauri::State;

use crate::error::AppResult;
use crate::net::endpoints::timelines;
use crate::state::AppState;

/// kind: home | public | tag | link | bookmarks | favourites | account
/// param: hashtag / url / account id (kind-dependent)
/// url: absolute continuation URL from the previous page (page.next)
#[tauri::command]
pub async fn timeline_fetch(
    state: State<'_, AppState>,
    kind: String,
    param: Option<String>,
    url: Option<String>,
) -> AppResult<timelines::TimelinePage> {
    let acc = super::active_account(&state)?;
    let limit = super::page_size(&state);
    let page = timelines::fetch(
        &state.http,
        &acc,
        &kind,
        param.as_deref(),
        url.as_deref(),
        limit,
    )
    .await?;
    // Remember the first page for an instant paint next launch.
    if url.is_none() {
        crate::cache::save_page(&state.data_dir, &acc.uuid, &kind, param.as_deref(), &page.items);
    }
    Ok(page)
}

/// Last cached first page for (kind, param) of the active account — empty
/// if nothing was cached yet. The frontend paints this immediately, then
/// replaces it with the live fetch.
#[tauri::command]
pub async fn timeline_cache_fetch(
    state: State<'_, AppState>,
    kind: String,
    param: Option<String>,
) -> AppResult<Vec<crate::api::models::Status>> {
    let acc = super::active_account(&state)?;
    Ok(crate::cache::load_page(&state.data_dir, &acc.uuid, &kind, param.as_deref()))
}
