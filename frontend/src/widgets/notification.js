// Notification card: kind -> {icon, text} description table.

import { el, initials } from '../core/util.js';
import { bindTime } from '../core/time.js';
import { nav } from '../core/nav.js';
import { renderStatus } from './status.js';

const KIND_TEXT = {
  favourite: ['★', 'favorited your post', 'favorite'],
  reblog: ['🔁', 'boosted your post', 'boost'],
  follow: ['＋', 'followed you', 'follow'],
  follow_request: ['＋', 'requested to follow you', 'follow'],
  reaction: ['💛', 'reacted to your post', 'favorite'],
  emoji_reaction: ['💛', 'reacted to your post', 'favorite'],
  'pleroma:emoji_reaction': ['💛', 'reacted to your post', 'favorite'],
  quote: ['❝', 'quoted your post', 'boost'],
  status: ['📣', 'posted', 'boost'],
  new_status: ['📣', 'posted', 'boost'],
  poll: ['📊', 'poll ended', 'boost'],
  poll_vote: ['📊', 'voted in your poll', 'boost'],
  'admin.sign_up': ['👤', 'new account signed up', 'follow'],
  'admin.report': ['⚑', 'new report', 'follow'],
};

export function renderNotification(notif) {
  const [icon, text, kindClass] = KIND_TEXT[notif.notificationType] ?? ['•', notif.notificationType ?? 'event', 'boost'];
  const account = notif.account ?? {};
  const isStatusKind = ['mention'].includes(notif.notificationType);

  const avatarBtn = el('button', { class: 'avatar mini', title: account.acct });
  if (account.avatar) avatarBtn.append(el('img', { src: account.avatar, alt: '', loading: 'lazy' }));
  else avatarBtn.textContent = initials(account.displayName || account.username);
  avatarBtn.onclick = (e) => {
    e.stopPropagation();
    import('../views/profile.js').then((m) => nav.push(() => new m.ProfileView(account.id || account.acct)));
  };

  const head = el('div', { class: `status-kind ${kindClass}` }, [
    `${icon} `,
    el('b', { text: account.displayName || account.acct || '?' }),
    ` ${text}`,
    el('div', { class: 'grow' }),
    el('span', { class: 'time muted', text: '' }),
  ]);
  bindTime(head.querySelector('.time'), notif.createdAt ?? new Date().toISOString());

  const body = el('div', { class: 'notif-body' }, [head]);
  if (notif.status && !isStatusKind) {
    body.append(el('div', { class: 'small muted markup', text: stripHtml(notif.status.content) }));
  }
  if (notif.status && isStatusKind) {
    body.append(renderStatus(notif.status, { ancestor: true }));
  }

  const row = el('div', { class: 'notification' }, [avatarBtn, body]);
  row.onclick = (e) => {
    if (e.target.closest('button, a, article.status')) return;
    if (notif.status) {
      import('../views/thread.js').then((m) => nav.push(() => new m.ThreadView(notif.status.id)));
    } else {
      import('../views/profile.js').then((m) => nav.push(() => new m.ProfileView(account.id || account.acct)));
    }
  };
  return row;
}

export function stripHtml(html) {
  const doc = new DOMParser().parseFromString(html ?? '', 'text/html');
  return doc.body.textContent ?? '';
}
