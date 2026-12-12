// Observable app state: accounts, settings, unread badge.

import { ipc, unwrapError } from './ipc.js';
import { toast } from './util.js';

class Store {
  constructor() {
    this.accounts = [];
    this.active = null; // uuid
    this.settings = { liveUpdates: true, timelinePageSize: 20, defaultVisibility: 'public', backgroundMode: true, desktopNotifications: true };
    this.unread = 0;
    this.listeners = new Set();
  }

  on(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  emit() { for (const cb of this.listeners) cb(); }

  get activeAccount() {
    return this.accounts.find((a) => a.uuid === this.active) ?? null;
  }

  async init() {
    try {
      this.settings = await ipc.settingsGet();
    } catch (e) { console.warn('settings load failed', e); }
    await this.refreshAccounts();
  }

  async refreshAccounts() {
    try {
      const view = await ipc.accountsList();
      this.accounts = view.accounts;
      this.active = view.active;
    } catch (e) {
      console.warn('accounts load failed', unwrapError(e).message);
      this.accounts = [];
      this.active = null;
    }
    this.emit();
  }

  async switchAccount(uuid) {
    if (uuid === this.active) return;
    try {
      await ipc.accountsSwitch(uuid);
      this.active = uuid;
      this.unread = 0;
      this.emit();
      window.dispatchEvent(new CustomEvent('account-switched'));
    } catch (e) { toast(unwrapError(e).message); }
  }

  async removeAccount(uuid) {
    try {
      await ipc.accountsRemove(uuid);
      await this.refreshAccounts();
      window.dispatchEvent(new CustomEvent('account-switched'));
    } catch (e) { toast(unwrapError(e).message); }
  }

  async saveSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    try {
      await ipc.settingsSet({ settings: this.settings });
    } catch (e) { console.warn('settings save failed', e); }
    this.emit();
  }

  setUnread(n) {
    if (this.unread !== n) { this.unread = n; this.emit(); }
  }
}

export const store = new Store();
