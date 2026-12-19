// ipc: core — the ONLY place that talks to Rust.
// Keep in sync with src-tauri/src/commands/ and events.rs.

const tauri = window.__TAURI__;
if (!tauri) {
  document.body.innerHTML =
    '<div class="status-message"><div class="title">Slonopotam must run inside Tauri</div>' +
    '<p>Use <code>cargo tauri dev</code>.</p></div>';
}

const call = (cmd, args) => {
  if (!tauri) return Promise.reject({ code: 'no_tauri', message: 'not running inside Tauri' });
  return tauri.core.invoke(cmd, args);
};

export const ipc = {
  // accounts
  accountsList: () => call('accounts_list'),
  accountsAddBegin: (instance) => call('accounts_add_begin', { instance }),
  accountsAddFinish: (sessionId, code) => call('accounts_add_finish', { sessionId, code }),
  accountsSwitch: (uuid) => call('accounts_switch', { uuid }),
  accountsRemove: (uuid) => call('accounts_remove', { uuid }),
  accountFetch: (id) => call('account_fetch', { id }),
  relationshipsFetch: (ids) => call('relationships_fetch', { ids }),
  relationshipModify: (id, action) => call('relationship_modify', { id, action }),
  instanceProbe: (instance) => call('instance_probe', { instance }),

  // timelines
  timelineFetch: (kind, param, url) => call('timeline_fetch', { kind, param: param ?? null, url: url ?? null }),
  timelineCacheFetch: (kind, param) => call('timeline_cache_fetch', { kind, param: param ?? null }),

  // statuses
  statusFetch: (id) => call('status_fetch', { id }),
  statusCreate: (params) => call('status_create', { params }),
  statusUpdate: (id, params) => call('status_update', { id, params }),
  statusDelete: (id) => call('status_delete', { id }),
  statusFavourite: (id, on) => call('status_favourite', { id, on }),
  statusReblog: (id, on) => call('status_reblog', { id, on }),
  statusBookmark: (id, on) => call('status_bookmark', { id, on }),
  statusMute: (id, on) => call('status_mute_conversation', { id, on }),
  statusReact: (id, name, on) => call('status_react', { id, name, on }),
  pollVote: (pollId, choices) => call('poll_vote', { pollId, choices }),

  // media (composer attachments). Picking goes through the native dialog
  // plugin; uploading/alt-text go through our own commands (Rust reads the
  // file — bytes never cross IPC).
  mediaPick: (options) => call('plugin:dialog|open', { options }),
  mediaUpload: (path, description) => call('media_upload', { path, description: description ?? null }),
  mediaUpdate: (id, description) => call('media_update', { id, description }),

  // notifications
  notificationsFetch: (url) => call('notifications_fetch', { url: url ?? null }),
  notificationsMarkRead: (lastReadId) => call('notifications_mark_read', { lastReadId }),

  // search
  searchAll: (q) => call('search_all', { q }),

  // settings
  settingsGet: () => call('settings_get'),
  settingsSet: (settings) => call('settings_set', { settings }),

  // streams
  streamsSubscribe: (topic) => call('streams_subscribe', { topic }),
  streamsUnsubscribe: (topic) => call('streams_unsubscribe', { topic }),

  // misc
  openExternal: (url) => call('open_external', { url }),
  appQuit: () => call('app_quit'),

  // events
  onStreamEvent: (cb) => tauri.event.listen('stream-event', (e) => cb(e.payload)),
};

// Normalize IPC rejection payloads ({ code, message } from error.rs) to Error.
export function unwrapError(e) {
  if (typeof e === 'object' && e && e.message) return e; // AppError
  return new Error(String(e));
}
