//! ipc: settings.

use tauri::{AppHandle, State};

use crate::error::AppResult;
use crate::settings::AppSettings;
use crate::state::AppState;

#[tauri::command]
pub async fn settings_get(state: State<'_, AppState>) -> AppResult<AppSettings> {
    Ok(state.settings.lock().unwrap().clone())
}

#[tauri::command]
pub async fn settings_set(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> AppResult<()> {
    settings.save(&state.data_dir)?;
    *state.settings.lock().unwrap() = settings;
    crate::streams::bg::sync(app.clone()).await;
    Ok(())
}
