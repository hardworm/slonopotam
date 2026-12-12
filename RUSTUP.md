# Rust toolchain for slonopotam (Tauri2)

## Recommendation: rustup (official)

**Install:**
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
# or: sudo snap install rustup  # version 1.29.0
```

**Why rustup, not apt:**
- Tauri2 needs `wasm32-unknown-unknown` target for the webview frontend — `apt install cargo` (1.93.1ubuntu1) does not include it and cannot add it.
- `rustup` manages stable/beta/nightly, adds targets (`rustup target add wasm32-unknown-unknown`), and updates toolchains (`rustup update`).
- `apt install rustup` (1.27.1-8) is outdated — the snap version (1.29.0) or the official installer is current.
- `cargo` from apt is fine for pure `cargo build` of a Rust binary, but **not sufficient for Tauri2** (which bundles a webview and needs the wasm target + `tauri-build`).

**Post-install:**
```bash
source ~/.cargo/env
rustup target add wasm32-unknown-unknown
cargo install tauri-cli --version "^2"
```

**For CI (GitHub Actions):** use `dtolnay/rust-toolchain@stable` — it installs via rustup automatically.

## What NOT to use
- `sudo apt install cargo` (1.93.1ubuntu1) — no wasm32 target, no `rustup update`, no Tauri2.
- `sudo apt install rustup` (1.27.1-8) — outdated, may not support current Tauri2 toolchain requirements.

## Verify
```bash
rustup --version
cargo --version
rustc --version
rustup target list --installed | grep wasm32-unknown-unknown
```