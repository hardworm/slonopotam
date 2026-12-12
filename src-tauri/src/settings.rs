use serde::{Deserialize, Serialize};

/// App-level settings, persisted as `settings.json` in the app data dir.
/// App-level settings. Per-account overrides
/// (default visibility etc.) are stored under `per_account` keyed by uuid.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppSettings {
    pub live_updates: bool,
    pub timeline_page_size: u32,
    pub default_visibility: String,
    pub default_language: String,
    pub show_sensitive_media: bool,
    /// Close button hides the window; the app keeps running (streams +
    /// notifications). Repeat launch re-shows the window.
    pub background_mode: bool,
    /// OS notifications for mentions/favorites/boosts/follows.
    pub desktop_notifications: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            live_updates: true,
            timeline_page_size: 20,
            default_visibility: "public".into(),
            default_language: String::new(),
            show_sensitive_media: false,
            background_mode: true,
            desktop_notifications: true,
        }
    }
}

impl AppSettings {
    pub fn load(data_dir: &std::path::Path) -> Self {
        std::fs::read_to_string(data_dir.join("settings.json"))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, data_dir: &std::path::Path) -> crate::error::AppResult<()> {
        let json = serde_json::to_string_pretty(self)?;
        std::fs::write(data_dir.join("settings.json"), json)?;
        Ok(())
    }
}
