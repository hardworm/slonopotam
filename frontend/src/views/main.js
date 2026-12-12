// Tabbed root page (Home / Notifications / Local)
// with a tab switcher; children keep their state and streams.

import { BaseView } from './base.js';
import { el } from '../core/util.js';
import { HomeTimeline } from './timelines.js';
import { NotificationsView } from './notifications.js';
import { LocalTimeline } from './timelines.js';
import { openComposer } from '../widgets/composer.js';
import { nav } from '../core/nav.js';
import { store } from '../core/store.js';

export class MainView extends BaseView {
  constructor() {
    super('Slonopotam');
    this.tabsEl = el('div', { class: 'tabs' });
    this.panelsEl = el('div', { class: 'grow', style: 'display:flex;flex-direction:column;min-height:0;' });

    this.tabs = [
      { id: 'home', label: 'Home', badge: null, view: new HomeTimeline() },
      { id: 'notifications', label: 'Notifications', badge: el('span', { class: 'badge hidden' }), view: new NotificationsView() },
      { id: 'local', label: 'Local', badge: null, view: new LocalTimeline() },
    ];
    this.active = this.tabs[0];

    for (const tab of this.tabs) {
      const btn = el('button', {}, [tab.label, tab.badge ?? null]);
      tab.button = btn;
      btn.onclick = () => this.switchTab(tab);
      this.tabsEl.append(btn);
      tab.view.header.classList.add('hidden'); // MainView has the headerbar
      tab.view.el.style.display = 'none';
      this.panelsEl.append(tab.view.el);
    }
    this.tabs[0].button.classList.add('active');
    this.active.view.el.style.display = '';
    // MainView doesn't scroll itself — tab panels replace the scroll area.
    this.stateStack.replaceChildren(this.panelsEl);
    this.el.insertBefore(this.tabsEl, this.stateStack);

    this.headerActions.append(
      el('button', {
        class: 'btn btn-flat btn-circular', title: 'Search (Ctrl+F)', text: '🔍',
        onclick: () => import('./search.js').then((m) => nav.push(() => new m.SearchView())),
      }),
      el('button', {
        class: 'btn btn-flat btn-circular', title: 'Settings (Ctrl+,)', text: '⚙',
        onclick: () => import('../dialogs/settings.js').then((m) => m.openSettingsDialog()),
      }),
      el('button', {
        class: 'btn btn-suggested', title: 'Compose (Ctrl+N)', text: '+',
        style: 'width:34px;border-radius:9999px',
        onclick: () => openComposer({}),
      }),
    );

    this._unread = () => {
      const b = this.tabs[1].badge;
      b.textContent = String(store.unread);
      b.classList.toggle('hidden', store.unread === 0);
    };
    store.on(this._unread);
  }

  switchTab(tab) {
    if (this.active === tab) { this.active.view.refresh(); return; }
    this.active.view.onHide();
    this.active.view.el.style.display = 'none';
    this.active = tab;
    for (const t of this.tabs) t.button.classList.toggle('active', t === tab);
    tab.view.el.style.display = '';
    tab.view.onShow();
  }

  onShow() {
    this.active.view.onShow();
    this._unread();
  }

  onHide() {
    this.active.view.onHide();
  }

  refresh() {
    this.active.view.refresh();
  }
}
