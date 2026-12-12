// Search view: one entry, three result sections (accounts/posts/hashtags).

import { BaseView } from './base.js';
import { el, initials } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { renderStatus } from '../widgets/status.js';
import { nav } from '../core/nav.js';
import { stripHtml } from '../widgets/notification.js';

export class SearchView extends BaseView {
  constructor(initialQuery = '') {
    super('Search');
    this.results = el('div', {});
    const entry = el('input', { class: 'entry', placeholder: 'Search posts, profiles, #hashtags…', value: initialQuery });
    const submit = () => this.doSearch(entry.value.trim());
    entry.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    this.scrollEl.append(el('div', { style: 'padding:12px' }, [entry]), this.results);
    if (initialQuery) submit();
    setTimeout(() => entry.focus(), 50);
  }

  async doSearch(q) {
    if (!q) return;
    this.results.replaceChildren();
    try {
      const r = await ipc.searchAll(q);
      if (r.accounts.length) {
        this.results.append(el('div', { class: 'search-section', text: 'Accounts' }));
        for (const a of r.accounts) {
          const av = el('div', { class: 'avatar mini' });
          if (a.avatar) av.append(el('img', { src: a.avatar, alt: '' })); else av.textContent = initials(a.displayName || a.username);
          const row = el('div', { class: 'search-account-row' }, [
            av,
            el('div', { class: 'grow' }, [
              el('div', { class: 'bold truncate', text: a.displayName || a.username }),
              el('div', { class: 'muted small truncate', text: `@${a.acct}` }),
            ]),
          ]);
          row.onclick = () => import('./profile.js').then((m) => nav.push(() => new m.ProfileView(a.id)));
          this.results.append(row);
        }
      }
      if (r.statuses.length) {
        this.results.append(el('div', { class: 'search-section', text: 'Posts' }));
        for (const s of r.statuses) this.results.append(renderStatus(s));
      }
      if (r.hashtags.length) {
        this.results.append(el('div', { class: 'search-section', text: 'Hashtags' }));
        const chips = el('div', { class: 'row wrap', style: 'padding:0 12px 12px' });
        for (const t of r.hashtags) {
          chips.append(el('button', {
            class: 'btn pill', text: `#${t.name}`,
            onclick: () => import('./timelines.js').then((m) => nav.push(() => new m.HashtagView(t.name))),
          }));
        }
        this.results.append(chips);
      }
      if (!r.accounts.length && !r.statuses.length && !r.hashtags.length) {
        this.results.append(el('div', { class: 'status-message' }, [el('div', { text: `No results for “${q}”` })]));
      }
    } catch (e) {
      this.results.replaceChildren(el('div', { class: 'status-message' }, [
        el('div', { class: 'title', text: 'Search failed' }),
        el('div', { text: unwrapError(e).message }),
      ]));
    }
  }
}
