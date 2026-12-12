//! Account storage: tokens never leave the Rust side.
//!
//! Persistence is written to BOTH places on every change:
//!  1. the OS keyring (`keyring` crate), and
//!  2. a `0600` JSON file in the app data dir.
//!
//! Mirroring matters: GNOME with auto-login keeps the `login` keyring
//! locked, so keyring reads fail after a reboot even when the write
//! succeeded earlier — without the file copy the user had to log in again
//! after every restart. The file is plaintext but strictly user-readable (0600).

use serde::{Deserialize, Serialize};

use crate::api::compat::{Backend, Features};
use crate::api::models::{Account, AccountPublic};
use crate::error::{AppError, AppResult};

const KEYRING_SERVICE: &str = "slonopotam";
const KEYRING_USER: &str = "accounts";
const FILE_NAME: &str = "accounts.private.json";

/// Full account record, including secrets — this never leaves the Rust side.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredAccount {
    pub uuid: String,
    pub instance: String, // https://host (no trailing slash)
    pub backend: Backend,
    pub features: Features,
    pub streaming_url: Option<String>,
    pub client_id: String,
    pub client_secret: String,
    pub access_token: String,
    pub profile: Account,
}

impl StoredAccount {
    /// What the frontend is allowed to see.
    pub fn public(&self) -> AccountPublic {
        AccountPublic {
            uuid: self.uuid.clone(),
            instance: self.instance.clone(),
            backend: self.backend.as_str().to_string(),
            profile: self.profile.clone(),
        }
    }
}

/// Everything we persist about sessions: accounts *and* which one is active
/// (so switching accounts survives a restart).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStore {
    pub active: Option<String>,
    pub accounts: Vec<StoredAccount>,
}

#[derive(Serialize, Deserialize)]
#[serde(untagged)]
enum Persisted {
    Current(AccountStore),
    /// Old format: a bare array, active = first account.
    Legacy(Vec<StoredAccount>),
}

fn parse(json: &str) -> AppResult<AccountStore> {
    match serde_json::from_str::<Persisted>(json)? {
        Persisted::Current(s) => Ok(s),
        Persisted::Legacy(accounts) => Ok(AccountStore {
            active: accounts.first().map(|a| a.uuid.clone()),
            accounts,
        }),
    }
}

fn keyring_entry() -> AppResult<keyring::Entry> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(AppError::from)
}

pub fn load(data_dir: &std::path::Path) -> AccountStore {
    load_with(data_dir, true)
}

/// `use_keyring=false` keeps unit tests out of the real user keyring.
fn load_with(data_dir: &std::path::Path, use_keyring: bool) -> AccountStore {
    // Try the keyring first (may fail when the login keyring is locked),
    // then the file copy; legacy bare-array files are still understood.
    if use_keyring {
        if let Ok(entry) = keyring_entry() {
            if let Ok(json) = entry.get_password() {
                if let Ok(store) = parse(&json) {
                    return store;
                }
            }
        }
    }
    if let Ok(json) = std::fs::read_to_string(data_dir.join(FILE_NAME)) {
        if !json.trim().is_empty() {
            if let Ok(store) = parse(&json) {
                return store;
            }
        }
    }
    AccountStore::default()
}

/// `use_keyring=false` keeps unit tests out of the real user keyring.
pub fn save(data_dir: &std::path::Path, store: &AccountStore, use_keyring: bool) -> AppResult<()> {
    let json = serde_json::to_string(store)?;

    if use_keyring {
        if let Ok(entry) = keyring_entry() {
            if store.accounts.is_empty() {
                let _ = entry.delete_credential();
            } else {
                let _ = entry.set_password(&json);
            }
        }
    }

    // Always mirror to disk — see the module docs.
    let path = data_dir.join(FILE_NAME);
    std::fs::create_dir_all(data_dir)?;
    std::fs::write(&path, json)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> AccountStore {
        let acc: StoredAccount = serde_json::from_value(serde_json::json!({
            "uuid": "u1",
            "instance": "https://mastodon.moscow",
            "backend": "mastodon",
            "features": {
                "quotePosting": true,
                "emojiReactions": "statusesreact",
                "groupNotifications": true,
                "localOnly": false
            },
            "streamingUrl": "wss://mastodon.moscow",
            "clientId": "c",
            "clientSecret": "s",
            "accessToken": "tok",
            "profile": { "id": "1", "username": "x", "acct": "x" }
        }))
        .expect("fixture account");
        AccountStore { active: Some("u1".into()), accounts: vec![acc] }
    }

    #[test]
    fn round_trip_survives_restart() {
        let dir = std::env::temp_dir().join(format!("slono-store-{}", std::process::id()));
        let store = fixture();
        save(&dir, &store, false).expect("save");
        let back = load_with(&dir, false);
        assert_eq!(back.accounts.len(), 1);
        assert_eq!(back.active.as_deref(), Some("u1"));
        assert_eq!(back.accounts[0].access_token, "tok");
        assert_eq!(back.accounts[0].streaming_url.as_deref(), Some("wss://mastodon.moscow"));
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn legacy_array_file_still_loads() {
        let dir = std::env::temp_dir().join(format!("slono-legacy-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let legacy = fixture();
        std::fs::write(
            dir.join(FILE_NAME),
            serde_json::to_string(&legacy.accounts).unwrap(),
        )
        .unwrap();
        let back = load_with(&dir, false);
        assert_eq!(back.accounts.len(), 1);
        assert_eq!(back.active.as_deref(), Some("u1"));
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn file_has_private_permissions() {
        let dir = std::env::temp_dir().join(format!("slono-perm-{}", std::process::id()));
        save(&dir, &fixture(), false).expect("save");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(dir.join(FILE_NAME)).unwrap().permissions().mode();
            assert_eq!(mode & 0o777, 0o600);
        }
        std::fs::remove_dir_all(&dir).ok();
    }
}

#[cfg(test)]
mod live {
    use super::*;

    /// `cargo test -- --ignored` — proves the OS keyring actually round-trips
    /// on this machine.
    #[test]
    #[ignore = "touches the user keyring"]
    fn keyring_round_trip() {
        // Cleanup of the one-off debugging item from an earlier session.
        if let Ok(old) = keyring::Entry::new(KEYRING_SERVICE, "inspect-me") {
            let _ = old.delete_credential();
        }
        let entry = keyring::Entry::new(KEYRING_SERVICE, "probe-test").unwrap();
        entry.set_password("probe-1").expect("set_password failed");
        assert_eq!(entry.get_password().expect("get_password failed"), "probe-1");
        entry.delete_credential().ok();
    }
}
