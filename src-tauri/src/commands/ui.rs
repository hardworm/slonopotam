//! ipc: misc UI helpers (external links through the opener plugin).

/// Opens an http(s) URL in the system browser. Any other scheme is refused.
#[tauri::command]
pub async fn open_external(url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("only http(s) URLs can be opened".into());
    }
    tauri_plugin_opener::open_url(&url, None::<&str>).map_err(|e| e.to_string())
}

/// Explicit exit (Settings -> Quit): with background mode the close button
/// only hides the window, so this is the deliberate way out.
#[tauri::command]
pub fn app_quit(app: tauri::AppHandle) {
    app.exit(0);
}
