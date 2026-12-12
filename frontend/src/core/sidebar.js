// Sidebar: active account row (+ switcher popup), places, compose.

import { el, initials } from '../core/util.js';
import { store } from './store.js';
import { nav } from './nav.js';
import { openAddAccountDialog, confirmRemoveAccount } from '../dialogs/new-account.js';

const PLACES = [
  { label: 'Home', icon: '🏠', home: true },
  { label: 'Federated', icon: '🌐', factory: () => import('../views/timelines.js').then((m) => new m.FederatedTimeline()) },
  { label: 'Bookmarks', icon: '🔖', factory: () => import('../views/timelines.js').then((m) => new m.BookmarksView()) },
  { label: 'Favorites', icon: '★', factory: () => import('../views/timelines.js').then((m) => new m.FavouritesView()) },
];

export function buildSidebar() {
  const root = document.getElementById('sidebar');

  const accountRow = el('div', { class: 'sidebar-account' });
  const composeBtn = el('button', {
    class: 'btn btn-suggested', style: 'margin:4px 0', text: '＋ New post',
    onclick: () => import('../widgets/composer.js').then((m) => m.openComposer({})),
  });

  const render = async () => {
    const acc = store.activeAccount;
    accountRow.replaceChildren();
    const av = el('div', { class: 'avatar' });
    if (acc?.profile.avatar) av.append(el('img', { src: acc.profile.avatar, alt: '' }));
    else av.textContent = acc ? initials(acc.profile.displayName || acc.profile.username) : '?';
    accountRow.append(av, el('div', { class: 'who grow' }, [
      el('span', { class: 'name truncate', text: acc ? (acc.profile.displayName || acc.profile.username) : 'No account' }),
      el('span', { class: 'muted small truncate', text: acc ? `@${acc.profile.acct}` : 'Log in to get started' }),
    ]));

    root.replaceChildren();
    root.append(accountRow, composeBtn, el('div', { style: 'height:8px' }));
    if (!acc) {
      root.append(el('button', {
        class: 'btn', text: 'Add account', onclick: () => openAddAccountDialog(),
      }));
      return;
    }
    for (const place of PLACES) {
      const badge = place.label === 'Notifications'
        ? el('span', { class: `badge${store.unread ? '' : ' hidden'}`, text: String(store.unread) })
        : null;
      const btn = el('button', { class: 'sidebar-place' }, [
        el('span', { text: `${place.icon} ${place.label}` }),
        el('div', { class: 'grow' }, [badge ?? '']),
      ]);
      btn.onclick = () => {
        document.getElementById('app').classList.remove('sidebar-open');
        if (place.home) nav.replaceRoot(() => nav.currentRootFactory());
        else import('../views/timelines.js').then((m) => {
          const ctors = { Federated: m.FederatedTimeline, Bookmarks: m.BookmarksView, Favorites: m.FavouritesView };
          nav.replaceRoot(() => new (ctors[place.label] ?? ctors.Federated)());
        });
      };
      root.append(btn);
    }
  };

  accountRow.onclick = () => showAccountPopup(accountRow);
  store.on(render);
  render();

  // Settings pinned at the bottom of the sidebar.
  root.append(
    el('div', { class: 'grow' }),
    el('button', {
      class: 'sidebar-place', style: 'margin-top:auto', text: '⚙ Settings',
      onclick: () => import('../dialogs/settings.js').then((m) => m.openSettingsDialog()),
    }),
  );
}

function showAccountPopup(anchor) {
  if (document.querySelector('.account-popup')) return;
  const popup = el('div', { class: 'account-popup' });
  for (const acc of store.accounts) {
    const row = el('button', { class: `account-row${acc.uuid === store.active ? ' active' : ''}` }, [
      el('div', { class: 'avatar mini' }, acc.profile.avatar
        ? [el('img', { src: acc.profile.avatar, alt: '' })]
        : [initials(acc.profile.displayName || acc.profile.username)]),
      el('div', { class: 'grow' }, [
        el('div', { class: 'truncate bold', text: acc.profile.displayName || acc.profile.username }),
        el('div', { class: 'truncate small muted', text: `@${acc.profile.acct}` }),
      ]),
    ]);
    row.onclick = async (e) => {
      e.stopPropagation();
      if (e.altKey) { await confirmRemoveAccount(acc.uuid, `@${acc.profile.acct}`); }
      else { store.switchAccount(acc.uuid); }
      popup.remove();
    };
    popup.append(row);
  }
  popup.append(el('button', {
    class: 'account-row', text: '＋ Add account',
    onclick: () => { popup.remove(); openAddAccountDialog(); },
  }));
  popup.append(el('div', { class: 'small muted', style: 'padding:4px 6px', text: 'Alt+click an account to remove it' }));
  anchor.append(popup);
  setTimeout(() => document.addEventListener('click', (e) => {
    if (!popup.contains(e.target) && e.target !== anchor) popup.remove();
  }, { once: true }));
}
