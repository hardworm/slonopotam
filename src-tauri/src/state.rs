//! Managed Tauri state: everything the commands operate on.

use std::{collections::HashMap, path::PathBuf, sync::Mutex};

use crate::auth::{
    oauth::PendingSessions,
    store::StoredAccount,
};
use crate::error::{AppError, AppResult};
use crate::settings::AppSettings;
use crate::streams::hub::StreamRegistry;

pub struct AppState {
    pub http: reqwest::Client,
    pub data_dir: PathBuf,
    pub accounts: Mutex<Accounts>,
    pub pending_oauth: Mutex<PendingSessions>,
    pub streams: tokio::sync::Mutex<StreamRegistry>,
    pub settings: Mutex<AppSettings>,
    /// Whether our permanent background "user" subscription is held
    /// (see streams/bg.rs).
    pub bg_held: Mutex<bool>,
}

#[derive(Default)]
pub struct Accounts {
    pub saved: Vec<StoredAccount>,
    pub active: Option<String>, // uuid
}

impl Accounts {
    pub fn active_account(&self) -> AppResult<&StoredAccount> {
        self.saved
            .iter()
            .find(|a| Some(&a.uuid) == self.active.as_ref())
            .ok_or_else(|| AppError::new("no_account", "no active account — add one first"))
    }

    pub fn find(&self, uuid: &str) -> Option<&StoredAccount> {
        self.saved.iter().find(|a| a.uuid == uuid)
    }
}

impl AppState {
    pub fn load(data_dir: PathBuf) -> AppResult<Self> {
        let http = reqwest::Client::builder()
            .user_agent(crate::net::user_agent())
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(|e| AppError::new("network", e.to_string()))?;
        let store = crate::auth::store::load(&data_dir);
        let active = store
            .active
            .or_else(|| store.accounts.first().map(|a| a.uuid.clone()));
        // Migration: existing keyring-only users get the 0600 mirror right
        // away, so a locked keyring after reboot can't wipe the session.
        if !store.accounts.is_empty() {
            let _ = crate::auth::store::save(
                &data_dir,
                &crate::auth::store::AccountStore {
                    active: active.clone(),
                    accounts: store.accounts.clone(),
                },
                true,
            );
        }
        let settings = AppSettings::load(&data_dir);
        Ok(Self {
            http,
            data_dir,
            accounts: Mutex::new(Accounts {
                saved: store.accounts,
                active,
            }),
            pending_oauth: Mutex::new(HashMap::new()),
            streams: tokio::sync::Mutex::new(StreamRegistry::new()),
            settings: Mutex::new(settings),
            bg_held: Mutex::new(false),
        })
    }

    pub fn persist_accounts(&self) -> AppResult<()> {
        let accounts = self.accounts.lock().unwrap();
        crate::auth::store::save(
            &self.data_dir,
            &crate::auth::store::AccountStore {
                active: accounts.active.clone(),
                accounts: accounts.saved.clone(),
            },
            true,
        )
    }
}
