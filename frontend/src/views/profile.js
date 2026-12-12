// Profile view: cover, avatar, note/fields, relationship button,
// statuses timeline (kind=account).

import { TimelineView } from './timeline.js';
import { el, initials, toast } from '../core/util.js';
import { renderMarkup, attachLinkHandler } from '../core/html.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { renderStatus } from '../widgets/status.js';

export class ProfileView extends TimelineView {
  constructor(idOrAcct) {
    super('Profile', {
      fetcher: (url) => ipc.timelineFetch('account', idOrAcct, url),
      makeItem: (s) => renderStatus(s),
      streamTopic: null,
    });
    this.idOrAcct = idOrAcct;
    this.account = null;
  }

  async onShow() {
    if (!this.account) {
      this.setLoading();
      try {
        this.account = await ipc.accountFetch(this.idOrAcct);
      } catch (e) {
        this.setError(unwrapError(e), () => this.onShow());
        return;
      }
      this.restoreContent();
      this.renderHeader();
    }
    return super.onShow();
  }

  refresh() {
    super.refresh();
    // reset() wiped scrollEl — put the profile header back
    if (this.headerEl) this.scrollEl.insertBefore(this.headerEl, this.listEl);
  }

  renderHeader() {
    const a = this.account;
    this.title = a.displayName || a.username;
    this.header.querySelector('h1').textContent = this.title;

    const avatar = el('div', { class: 'avatar' });
    if (a.avatar) avatar.append(el('img', { src: a.avatar, alt: '' }));
    else avatar.textContent = initials(a.displayName || a.username);

    const relBtn = el('button', { class: 'btn btn-suggested', text: 'Follow' });
    ipc.relationshipsFetch([a.id])
      .then(([rel]) => paintRelation(relBtn, rel, () => this.refresh()))
      .catch(() => relBtn.remove());

    relBtn.onclick = () => {
      const action = relBtn.dataset.action;
      if (!action) return;
      ipc.relationshipModify(a.id, action)
        .then((rel) => { paintRelation(relBtn, rel, () => this.refresh()); this.refresh(); })
        .catch((e) => toast(unwrapError(e).message));
    };

    const header = el('div', { class: 'profile-header' }, [
      el('div', { class: 'profile-cover', style: a.header ? `background-image:url(${JSON.stringify(a.header)})` : '' }),
      el('div', { class: 'profile-top' }, [
        avatar,
        el('div', { class: 'grow' }, [
          el('div', { class: 'bold', text: a.displayName || a.username }),
          el('div', { class: 'muted small', text: `@${a.acct}` }),
        ]),
        relBtn,
        el('button', {
          class: 'btn btn-flat btn-circular', title: 'Open in browser', text: '↗',
          onclick: () => ipc.openExternal(a.url).catch(() => {}),
        }),
      ]),
      a.note ? el('div', { class: 'profile-note markup' }) : null,
      a.fields?.length ? el('div', { class: 'profile-fields' },
        a.fields.map((f) => el('div', { class: 'field' }, [
          el('div', { class: 'muted small', text: f.name }),
          el('div', { class: 'value markup' }),
        ]))) : null,
      el('div', { class: 'profile-counts' }, [
        el('span', { text: `${a.statusesCount} posts` }),
        el('span', { text: `${a.followingCount} following` }),
        el('span', { text: `${a.followersCount} followers` }),
      ]),
    ]);

    if (a.note) {
      const noteEl = header.querySelector('.profile-note');
      noteEl.append(renderMarkup(a.note));
      attachLinkHandler(noteEl);
    }
    if (a.fields?.length) {
      const values = header.querySelectorAll('.profile-fields .value');
      a.fields.forEach((f, i) => {
        values[i].append(renderMarkup(f.value));
        attachLinkHandler(values[i]);
      });
    }

    this.headerEl = header;
    this.scrollEl.insertBefore(header, this.listEl);
  }
}

function paintRelation(btn, rel, _refresh) {
  delete btn.dataset.action;
  if (rel.following) { btn.textContent = 'Following'; btn.dataset.action = 'unfollow'; btn.classList.remove('btn-suggested'); }
  else if (rel.requested) { btn.textContent = 'Requested'; btn.dataset.action = 'unfollow'; }
  else if (rel.blocking) { btn.textContent = 'Blocked'; btn.dataset.action = 'unblock'; }
  else if (rel.muting) { btn.textContent = 'Muted'; btn.dataset.action = 'unmute'; btn.classList.remove('btn-suggested'); }
  else { btn.textContent = 'Follow'; btn.dataset.action = 'follow'; }
}
