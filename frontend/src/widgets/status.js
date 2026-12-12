// Post card with spoiler, media, poll, preview
// card, reactions and an optimistic actions row.

import { el, toast, confirmDialog } from '../core/util.js';
import { renderMarkup, attachLinkHandler } from '../core/html.js';
import { bindTime } from '../core/time.js';
import { initials } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { store } from '../core/store.js';
import { nav } from '../core/nav.js';
import { renderAttachments } from './attachments.js';
import { renderPoll } from './poll.js';

const VISIBILITY_ICON = { public: '🌐', unlisted: '🔒', private: '✉', direct: '✉', local: '🏠' };

export function renderStatus(status, opts = {}) {
  const isBoost = Boolean(status.reblog);
  const formal = status.reblog ?? status;
  const account = formal.account ?? {};
  const spoiler = formal.spoilerText && formal.spoilerText.trim();
  const sensitiveMedia = formal.sensitive && !store.settings.showSensitiveMedia;

  const node = el('article', {
    class: `status${opts.detail ? ' focus thread-root' : ''}${opts.ancestor ? ' ancestor' : ''}`,
  });
  node.dataset.statusId = status.id;

  const avatarBtn = el('button', { class: 'avatar', title: account.acct });
  if (account.avatar) avatarBtn.append(el('img', { src: account.avatar, alt: '', loading: 'lazy' }));
  else avatarBtn.textContent = initials(account.displayName || account.username);
  avatarBtn.onclick = (e) => {
    e.stopPropagation();
    import('../views/profile.js').then((m) => nav.push(() => new m.ProfileView(account.id || account.acct)));
  };

  const kindLine = isBoost
    ? el('div', { class: 'status-kind boost' }, [
        '🔁 ', `${(status.account?.displayName || status.account?.acct) ?? 'Someone'} boosted`,
      ])
    : null;

  const byline = el('div', { class: 'status-byline' }, [
    el('span', { class: 'name truncate', text: account.displayName || account.username || '?' }),
    el('span', { class: 'acct truncate', text: `@${account.acct ?? ''}` }),
    el('span', { class: 'grow' }),
    el('span', { class: 'time', text: '' }),
    el('span', { class: 'small muted', text: VISIBILITY_ICON[formal.visibility] ?? '' }),
  ]);
  bindTime(byline.querySelector('.time'), formal.createdAt ?? new Date().toISOString());

  const main = el('div', { class: 'status-main' });
  if (kindLine) main.append(kindLine);
  main.append(byline);

  // content (possibly hidden behind CW spoiler)
  const body = el('div', { class: 'markup' });
  body.append(renderMarkup(formal.content));
  attachLinkHandler(body);

  const revealable = [body];

  if (formal.mediaAttachments?.length) {
    revealable.push(renderAttachments(formal.mediaAttachments, sensitiveMedia));
  }
  if (formal.poll) revealable.push(renderPoll(formal.poll));
  if (formal.card && (formal.card.url || formal.card.title) && !formal.mediaAttachments?.length) {
    revealable.push(renderPreviewCard(formal.card));
  }

  if (spoiler) {
    const box = el('div', { class: 'spoiler-box' }, [
      el('div', { class: 'bold', text: formal.spoilerText }),
      el('button', { class: 'btn pill', style: 'align-self:flex-start', text: 'Show more' }),
    ]);
    let revealed = false;
    const contentWrap = el('div');
    box.querySelector('button').onclick = (e) => {
      e.stopPropagation();
      revealed = !revealed;
      box.querySelector('button').textContent = revealed ? 'Show less' : 'Show more';
      contentWrap.replaceChildren();
      if (revealed) for (const n of revealable) contentWrap.append(n);
    };
    main.append(box, contentWrap);
  } else {
    main.append(...revealable);
  }

  // reactions (Rust already picked the right source per backend)
  const reactions = formal.emojiReactions?.length
    ? formal.emojiReactions
    : (formal.pleroma?.emojiReactions ?? formal.reactions ?? []);
  if (reactions.length) {
    const row = el('div', { class: 'reactions' });
    for (const r of reactions) {
      const btn = el('button', { class: `reaction${r.me ? ' on' : ''}` });
      if (r.url) btn.append(el('img', { src: r.url, alt: r.name }));
      btn.append(document.createTextNode(`${r.name} ${r.count}`));
      btn.onclick = (e) => {
        e.stopPropagation();
        ipc.statusReact(status.id, r.name, !r.me)
          .then((updated) => swap(node, updated))
          .catch((err) => toast(unwrapError(err).message));
      };
      row.append(btn);
    }
    main.append(row);
  }

  main.append(renderActions(status, formal));
  node.append(avatarBtn, main);

  node.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    import('../views/thread.js').then((m) => nav.push(() => new m.ThreadView(status.id)));
  });

  return node;
}

function renderActions(status, formal) {
  const canBoost = formal.visibility !== 'private' && formal.visibility !== 'direct';
  const actions = el('div', { class: 'status-actions' });

  const btn = (cls, icon, count, title) => {
    const b = el('button', { class: `${cls}${status[cls] ? ' on' : ''}`, title });
    b.append(document.createTextNode(`${icon} ${count || ''}`.trim()));
    return b;
  };

  const reply = btn('reply', '💬', formal.repliesCount ?? 0, 'Reply');
  reply.onclick = (e) => {
    e.stopPropagation();
    import('./composer.js').then((m) => m.openComposer({
      inReplyTo: {
        id: status.id,
        acct: formal.account?.acct,
        visibility: formal.visibility,
      },
    }));
  };

  const boost = btn('boost', '🔁', formal.reblogsCount ?? 0, 'Boost');
  if (canBoost) {
    boost.classList.toggle('on', Boolean(status.reblogged));
    boost.onclick = (e) => { e.stopPropagation(); toggleAction(nodeOf(boost), status, 'reblog', boost); };
  } else {
    boost.disabled = true;
  }

  const favorite = btn('favorite', '★', formal.favouritesCount ?? 0, 'Favorite');
  favorite.onclick = (e) => { e.stopPropagation(); toggleAction(nodeOf(favorite), status, 'favourite', favorite); };

  const bookmark = btn('bookmark', '🔖', 0, 'Bookmark');
  bookmark.classList.toggle('on', Boolean(status.bookmarked));
  bookmark.onclick = (e) => { e.stopPropagation(); toggleAction(nodeOf(bookmark), status, 'bookmark', bookmark); };

  const more = el('button', { class: 'more', text: '⋯', title: 'More' });
  more.onclick = (e) => {
    e.stopPropagation();
    openMoreMenu(more, status, formal);
  };

  actions.append(reply, boost, favorite, bookmark, el('div', { class: 'grow' }), more);
  return actions;
}

function nodeOf(el_) {
  while (el_ && !el_.classList?.contains('status')) el_ = el_.parentNode;
  return el_;
}

async function toggleAction(node, status, action, btn) {
  const isOn = !btn.classList.contains('on');
  btn.classList.toggle('on', isOn); // optimistic
  const commands = { favourite: ipc.statusFavourite, reblog: ipc.statusReblog, bookmark: ipc.statusBookmark };
  try {
    const updated = await commands[action](status.id, isOn);
    swap(node, updated);
  } catch (e) {
    btn.classList.toggle('on', !isOn); // rollback
    const err = unwrapError(e);
    if (err.code === 'http_404') toast('Post no longer exists');
    else toast(err.message);
  }
}

export function swap(oldNode, status) {
  const fresh = renderStatus(status, {
    detail: oldNode.classList.contains('thread-root'),
    ancestor: oldNode.classList.contains('ancestor'),
  });
  fresh.dataset.entityId = oldNode.dataset.entityId;
  oldNode.replaceWith(fresh);
  return fresh;
}

function openMoreMenu(anchor, status, formal) {
  const menu = el('div', { class: 'account-popup', style: 'left:auto;right:0;top:100%;width:220px' });
  const item = (label, cb) => menu.append(el('button', {
    class: 'account-row', text: label,
    onclick: (e) => { e.stopPropagation(); close(); cb(); },
  }));
  item('Open in browser', () => ipc.openExternal(formal.url ?? '').catch(() => {}));
  item(formal.muted ? 'Unmute conversation' : 'Mute conversation', () =>
    ipc.statusMute(status.id, !formal.muted)
      .then((s) => swap(nodeOf(anchor), s))
      .catch((e) => toast(unwrapError(e).message)));
  if (status.application?.name) {
    menu.append(el('div', { class: 'small muted', style: 'padding:4px 6px', text: `via ${status.application.name}` }));
  }
  if (store.activeAccount && formal.account?.acct === store.activeAccount.profile.acct) {
    item('Delete', async () => {
      const { confirmDialog } = await import('../core/util.js');
      if (!await confirmDialog('Delete post?', 'This cannot be undone.', 'Delete')) return;
      ipc.statusDelete(status.id)
        .then(() => nodeOf(anchor).remove())
        .catch((e) => toast(unwrapError(e).message));
    });
  }
  const close = () => menu.remove();
  anchor.parentElement.append(menu);
  setTimeout(() => document.addEventListener('click', close, { once: true }));
}

function renderPreviewCard(card) {
  const body = el('div', { class: 'pc-body' }, [
    el('div', { class: 'pc-title truncate', text: card.title }),
    card.description ? el('div', { class: 'pc-desc truncate', text: card.description }) : null,
    el('div', { class: 'pc-host truncate', text: card.providerName || card.url }),
  ]);
  const box = el('div', { class: 'preview-card' }, [
    card.image ? el('img', { src: card.image, alt: '', loading: 'lazy' }) : null,
    body,
  ]);
  box.onclick = (e) => { e.stopPropagation(); ipc.openExternal(card.url).catch(() => {}); };
  return box;
}
