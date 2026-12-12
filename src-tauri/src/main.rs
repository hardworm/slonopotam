// No console window on Windows release builds (standard Tauri attribute).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    slonopotam_lib::run()
}
