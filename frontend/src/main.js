// App bootstrap: init store, sidebar, stream event bridge, shortcuts.

import { ipc } from './core/ipc.js';
import { store } from './core/store.js';
import { nav } from './core/nav.js';
import { buildSidebar } from './core/sidebar.js';
import { MainView } from './views/main.js';
import { openComposer } from './widgets/composer.js';

// Rust `stream-event` -> DOM 'stream' event consumed by TimelineView.
ipc.onStreamEvent((payload) => {
  window.dispatchEvent(new CustomEvent('stream', { detail: payload }));
  if (payload.topic === 'user:notification' && payload.event === 'notification') {
    const view = nav.current();
    const onNotifications = view?.active?.id === 'notifications'; // MainView tab
    if (!onNotifications) store.setUnread(store.unread + 1);
  }
});

// Alt+Home: back to the root page.
window.addEventListener('go-home', () => {
  if (nav.isHome) nav.current()?.refresh();
  else nav.replaceRoot(() => nav.currentRootFactory());
});

// Global shortcuts (subset of the standard accelerator set).
window.addEventListener('keydown', (e) => {
  const inEntry = e.target.matches('input, textarea, select');
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
    if (e.key === 'n' && !inEntry) { e.preventDefault(); openComposer({}); }
    if (e.key === 'f' && !inEntry) {
      e.preventDefault();
      import('./views/search.js').then((m) => nav.push(() => new m.SearchView()));
    }
    if (e.key === 'r') { e.preventDefault(); nav.current()?.refresh(); }
    if (e.key === 'k') { e.preventDefault(); nav.back(); }
  }
});

// Boot: welcome screen when logged out, MainView when logged in.
await store.init();
buildSidebar();

const { WelcomeView } = await import('./views/welcome.js');
nav.currentRootFactory = () => (store.activeAccount ? new MainView() : new WelcomeView());
nav.push(() => nav.currentRootFactory());

// first account added on Welcome -> MainView
window.addEventListener('account-added', () => {
  if (nav.current() instanceof WelcomeView) nav.replaceRoot(() => new MainView());
});
// last account removed -> back to Welcome
window.addEventListener('account-switched', () => {
  if (!store.activeAccount && !(nav.current() instanceof WelcomeView)) {
    nav.replaceRoot(() => new WelcomeView());
  }
});

// Ctrl+comma opens Settings (GNOME convention).
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === ',') {
    e.preventDefault();
    import('./dialogs/settings.js').then((m) => m.openSettingsDialog());
  }
});

