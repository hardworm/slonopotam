# Slonopotam — a Fediverse client for desktop (Tauri 2)

Mastodon-API client for Linux/Windows/macOS built on **Tauri 2**: Rust owns
the protocol (HTTP, OAuth2, streaming WebSockets, keyring, caching), the
static frontend (plain ES modules, **no npm, no build step**) renders a
libadwaita-style UI. The full design lives in
[ARCHITECTURE.md](./ARCHITECTURE.md).

## Features

- Timelines: Home / Local / Federated / hashtag / bookmarks-style views,
  infinite scroll (RFC 5988 `Link` pagination), pull-to-refresh
- Live updates over the Mastodon streaming API (one WebSocket per topic,
  30s keepalive, backoff reconnect), new-post queue when scrolled away
- Notifications tab with unread badge and mark-read
- **Thread view as a real reply tree** — every answer sits under its parent,
  indented per depth
- Composer: CW, visibility, reply context, **media attachments** (upload
  images/video/audio with alt text), optimistic actions
  (favourite/boost/bookmark)
- Profiles: follow/unfollow/request state machine, mute/block, posts
- Search: accounts / posts / hashtags
- Multi-account, multiple instances; OAuth2 with manual code (works without
  custom URL schemes); session survives reboots (keyring + 0600 file mirror)
- **Background mode**: closing the window keeps the app running; desktop
  notifications for mentions, favorites, boosts, follows; relaunching re-shows
  the window (single-instance); Quit lives in Settings
- Works against Mastodon, Glitch, Pleroma, Akkoma, Gotosocial
  (backend quirks isolated in `src-tauri/src/api/compat.rs`)

## Build

Prerequisites: Rust (rustup), Tauri 2 CLI (`cargo install tauri-cli`), on
Linux the usual GTK4/webkit2gtk-4.1 dev packages.

```bash
cargo tauri build --bundles deb        # .deb
cargo tauri build --bundles appimage   # AppImage
cd src-tauri && cargo xwin build --release --target x86_64-pc-windows-msvc
                                       # portable Windows exe (no wine needed)
```

CI (`.github/workflows/`) builds Linux/Windows/macOS artifacts on push.

## Development

```bash
cargo tauri dev                        # serves frontend/ on :1420 automatically
```

Pure-frontend iteration without Rust: open `frontend/devmock.html` in a
browser — `devmock.js` mocks the whole IPC surface. Import sanity check:

```bash
node frontend/scripts/check-imports.mjs
```

Tests:

```bash
cargo test                             # unit tests
cargo test -- --ignored                # live probes against public instances
```

## Architecture in one paragraph

The IPC contract (`frontend/src/core/ipc.js` ↔ `src-tauri/src/commands/` +
`events.rs`) is the only boundary: commands are thin facades, all backend
branching lives in `api/compat.rs`, all incoming JSON is normalized (snake →
camel, null-keys dropped) in one place (`api/json_case.rs`). Tokens never
leave the Rust side — the frontend only ever sees account ids.

## Icons

Source of truth: `assets/app-icon.png` (1024×1024). Regenerate the whole set
with `cargo tauri icon assets/app-icon.png`.
