//! Slonopotam entry point: builds Tauri app state, plugins and the IPC surface.

mod api;
mod auth;
mod cache;
mod commands;
mod error;
mod events;
mod net;
mod settings;
mod state;
mod streams;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Relaunch while running in the background -> re-show the window
        // instead of opening a second instance.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        // Native file picker for composer media uploads (paths only — the
        // bytes are read and sent by Rust, see commands/media.rs).
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            app.manage(state::AppState::load(data_dir)?);
            // Background service: keep the active account's `user` stream
            // connected so notifications flow even with the window hidden.
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(streams::bg::sync(handle));
            Ok(())
        })
        // Close button = hide (background mode); Settings -> Quit
        // or a repeat launch are the ways back in/out.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let bg = window.state::<state::AppState>().settings.lock().unwrap().background_mode;
                if bg {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::accounts::accounts_list,
            commands::accounts::accounts_add_begin,
            commands::accounts::accounts_add_finish,
            commands::accounts::accounts_switch,
            commands::accounts::accounts_remove,
            commands::accounts::account_fetch,
            commands::accounts::relationships_fetch,
            commands::accounts::relationship_modify,
            commands::accounts::instance_probe,
            commands::timelines::timeline_fetch,
            commands::timelines::timeline_cache_fetch,
            commands::statuses::status_fetch,
            commands::statuses::status_create,
            commands::statuses::status_update,
            commands::statuses::status_delete,
            commands::statuses::status_favourite,
            commands::statuses::status_reblog,
            commands::statuses::status_bookmark,
            commands::statuses::status_mute_conversation,
            commands::statuses::status_react,
            commands::statuses::poll_vote,
            commands::media::media_upload,
            commands::media::media_update,
            commands::notifications::notifications_fetch,
            commands::notifications::notifications_mark_read,
            commands::search::search_all,
            commands::settings::settings_get,
            commands::settings::settings_set,
            commands::streams::streams_subscribe,
            commands::streams::streams_unsubscribe,
            commands::ui::open_external,
            commands::ui::app_quit,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Slonopotam");
}
