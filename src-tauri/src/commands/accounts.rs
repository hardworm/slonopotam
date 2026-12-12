//! ipc: accounts — add/switch/remove + profiles/relationships.

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::auth::oauth;
use crate::api::models::{Account, AccountPublic, Relationship};
use crate::error::{AppError, AppResult};
use crate::net::endpoints::{accounts as api_accounts, instance as api_instance};
use crate::state::AppState;
use super::streams;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountsView {
    pub accounts: Vec<AccountPublic>,
    pub active: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddAccountBegin {
    pub session_id: String,
    pub authorize_url: String,
    pub instance_title: String,
    pub instance_version: String,
    pub backend: &'static str,
}

#[tauri::command]
pub async fn accounts_list(state: State<'_, AppState>) -> AppResult<AccountsView> {
    let guard = state.accounts.lock().unwrap();
    Ok(AccountsView {
        accounts: guard.saved.iter().map(|a| a.public()).collect(),
        active: guard.active.clone(),
    })
}

#[tauri::command]
pub async fn accounts_add_begin(
    state: State<'_, AppState>,
    instance: String,
) -> AppResult<AddAccountBegin> {
    let (pending, begin) = oauth::begin(&state.http, &instance).await?;
    state
        .pending_oauth
        .lock()
        .unwrap()
        .insert(begin.session_id.clone(), pending);
    Ok(AddAccountBegin {
        session_id: begin.session_id,
        authorize_url: begin.authorize_url,
        instance_title: begin.instance_title,
        instance_version: begin.instance_version,
        backend: begin.backend,
    })
}

#[tauri::command]
pub async fn accounts_add_finish(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    code: String,
) -> AppResult<AccountPublic> {
    let pending = state
        .pending_oauth
        .lock()
        .unwrap()
        .remove(&session_id)
        .ok_or_else(|| AppError::new("oauth", "login session expired, start again"))?;
    let account = oauth::finish(&state.http, &pending, &code).await?;
    let public = account.public();
    {
        let mut guard = state.accounts.lock().unwrap();
        // First account becomes active.
        let activate = guard.active.is_none();
        guard.saved.push(account);
        if activate {
            guard.active = Some(public.uuid.clone());
        }
    }
    state.persist_accounts()?;
    crate::streams::bg::sync(app.clone()).await;
    Ok(public)
}

#[tauri::command]
pub async fn accounts_switch(
    app: AppHandle,
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<AccountPublic> {
    {
        let mut guard = state.accounts.lock().unwrap();
        if guard.find(&uuid).is_none() {
            return Err(AppError::new("not_found", "unknown account"));
        }
        guard.active = Some(uuid.clone());
    }
    state.persist_accounts()?;
    // Account switched: kill streams, the frontend re-subscribes.
    streams::reset_all(&state).await;
    crate::streams::bg::sync(app.clone()).await;
    let guard = state.accounts.lock().unwrap();
    Ok(guard.find(&uuid).unwrap().public())
}

#[tauri::command]
pub async fn accounts_remove(
    app: AppHandle,
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<()> {
    let account = {
        let guard = state.accounts.lock().unwrap();
        guard
            .find(&uuid)
            .cloned()
            .ok_or_else(|| AppError::new("not_found", "unknown account"))?
    };
    oauth::revoke(&state.http, &account).await;
    {
        let mut guard = state.accounts.lock().unwrap();
        guard.saved.retain(|a| a.uuid != uuid);
        if guard.active.as_deref() == Some(uuid.as_str()) {
            guard.active = guard.saved.first().map(|a| a.uuid.clone());
        }
    }
    state.persist_accounts()?;
    crate::cache::clear_account(&state.data_dir, &uuid);
    streams::reset_all(&state).await;
    crate::streams::bg::sync(app.clone()).await;
    Ok(())
}

#[tauri::command]
pub async fn account_fetch(state: State<'_, AppState>, id: String) -> AppResult<Account> {
    let acc = super::active_account(&state)?;
    if id.contains('@') {
        api_accounts::resolve_acct(&state.http, &acc, &id).await
    } else {
        api_accounts::fetch_account(&state.http, &acc, &id).await
    }
}

#[tauri::command]
pub async fn relationships_fetch(
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> AppResult<Vec<Relationship>> {
    let acc = super::active_account(&state)?;
    api_accounts::relationships(&state.http, &acc, &ids).await
}

#[tauri::command]
pub async fn relationship_modify(
    state: State<'_, AppState>,
    id: String,
    action: String,
) -> AppResult<Relationship> {
    let acc = super::active_account(&state)?;
    api_accounts::modify(&state.http, &acc, &id, &action).await
}

/// Unauthenticated connectivity probe used by the login dialog before OAuth.
#[tauri::command]
pub async fn instance_probe(
    state: State<'_, AppState>,
    instance: String,
) -> AppResult<serde_json::Value> {
    let base = api_instance::normalize_instance(&instance)?;
    let (inst, nodeinfo) = api_instance::probe(&state.http, &base).await?;
    Ok(serde_json::json!({
        "title": inst.title,
        "version": inst.version,
        "description": inst.description,
        "software": nodeinfo.map(|n| n.software.name),
    }))
}
