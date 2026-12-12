//! The permanent background subscription: while the app is alive we hold one
//! reference on the active account's `user` stream, independent of how many
//! frontend views are subscribed. This keeps the WebSocket connected when the
//! window is hidden: the app runs as a background service so notifications can
//! fire from Rust.

use tauri::{AppHandle, Manager};

use crate::state::AppState;
use super::hub;

const BG_TOPIC: &str = "user";

/// Bring the background subscription in line with settings + active account.
/// Called at startup and after every settings/account change.
pub async fn sync(app: AppHandle) {
    let state = app.state::<AppState>();
    let want = {
        let s = state.settings.lock().unwrap();
        s.live_updates && s.background_mode
    };
    let account = state.accounts.lock().unwrap().active_account().cloned().ok();
    let want_held = want && account.is_some();
    let held = *state.bg_held.lock().unwrap();
    if want_held == held {
        return;
    }
    let mut registry = state.streams.lock().await;
    if want_held {
        hub::subscribe(app.clone(), &mut registry, &account.unwrap(), BG_TOPIC.to_string());
    } else {
        hub::unsubscribe(&mut registry, BG_TOPIC);
    }
    *state.bg_held.lock().unwrap() = want_held;
}
