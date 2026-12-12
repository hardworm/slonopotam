// First-run screen: shown instead of MainView when no account is logged in —
// a real onboarding entry instead of an empty state.

import { BaseView } from './base.js';
import { el } from '../core/util.js';
import { store } from '../core/store.js';

export class WelcomeView extends BaseView {
  constructor() {
    super('Slonopotam');
    this.scrollEl.remove(); // no scroll area needed, stateStack holds the content

    const addBtn = el('button', {
      class: 'btn btn-suggested', text: '＋ Add account',
      onclick: () => import('../dialogs/new-account.js').then((m) => m.openAddAccountDialog()),
    });
    const settingsBtn = el('button', {
      class: 'btn', text: '⚙ Settings',
      onclick: () => import('../dialogs/settings.js').then((m) => m.openSettingsDialog()),
    });

    this.stateStack.append(el('div', { class: 'welcome' }, [
      el('div', { class: 'welcome-logo', text: '🐇' }),
      el('div', { class: 'title', text: 'Welcome to Slonopotam' }),
      el('div', {
        text: 'A Fediverse client for Mastodon, Glitch, Hometown, Pleroma, Akkoma and friends. Sign in with your account to see your home timeline and notifications.',
      }),
      el('div', { class: 'row wrap', style: 'justify-content:center' }, [addBtn, settingsBtn]),
      el('div', { class: 'small muted', text: 'You can add more than one account later — click the account row in the sidebar.' }),
    ]));

    this.headerActions.append(el('button', {
      class: 'btn btn-flat btn-circular', title: 'Settings', text: '⚙',
      onclick: () => import('../dialogs/settings.js').then((m) => m.openSettingsDialog()),
    }));

    // first account added -> switch to the main UI
    this._offAccounts = store.on(() => {
      if (store.activeAccount) window.dispatchEvent(new CustomEvent('account-added'));
    });
  }

  destroy() {
    this._offAccounts();
  }

  refresh() {}
}
