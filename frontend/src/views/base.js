// Base view: header + loading/empty/error states + scroll area.

import { el, statusMessage, spinner } from '../core/util.js';
import { nav } from '../core/nav.js';
import { store } from '../core/store.js';

export class BaseView {
  /** opts.chrome=false -> no own headerbar (embedded into MainView). */
  constructor(title, opts = {}) {
    this.title = title;
    this._hidden = true; // stream events must not touch a never-shown view
    this.header = el('div', { class: 'headerbar' }, [
      el('button', {
        class: 'btn btn-flat btn-circular back-btn', 'aria-label': 'Back', title: 'Back',
        text: '←', onclick: () => nav.back(),
      }),
      el('button', {
        class: 'btn btn-flat btn-circular menu-btn', 'aria-label': 'Menu', text: '☰',
        onclick: () => document.getElementById('app').classList.toggle('sidebar-open'),
      }),
      el('h1', { text: title }),
    ]);
    this.headerActions = el('div', { class: 'row' });
    this.header.append(this.headerActions);

    this.stateStack = el('div', { class: 'grow', style: 'display:flex;flex-direction:column;min-height:0;' });
    this.scrollEl = el('div', { class: 'view-scroll' });
    this.stateStack.append(this.scrollEl);

    if (opts.chrome === false) this.header.classList.add('hidden');
    // Layout (flex column, height) lives in CSS `.view` — inline styles here
    // would be wiped by MainView's show/hide (`style.display = ''`).
    this.el = el('div', { class: 'view' }, [
      this.header,
      this.stateStack,
    ]);
  }

  setLoading() {
    this.stateStack.replaceChildren(spinner());
  }

  setEmpty(title, subtitle, actionLabel, onAction) {
    this.stateStack.replaceChildren(statusMessage(title, subtitle, actionLabel, onAction));
  }

  setError(err, retryCb) {
    const title = err && err.code === 'no_account'
      ? 'No account added yet'
      : 'Something went wrong';
    const subtitle = err && err.message ? err.message : String(err);
    this.stateStack.replaceChildren(statusMessage(title, subtitle, 'Retry', retryCb));
  }

  restoreContent() {
    if (!this.stateStack.querySelector('.view-scroll')) {
      this.stateStack.replaceChildren(this.scrollEl);
    }
  }

  refresh() {}
  onShow() { this._hidden = false; }
  onHide() { this._hidden = true; }  destroy() {}
}
