// App settings dialog (modal, AdwDialog style).

import { el } from '../core/util.js';
import { store } from '../core/store.js';

export function openSettingsDialog() {
  const backdrop = el('div', { class: 'dialog-backdrop' });
  const close = () => backdrop.remove();

  const toggle = (label, key) => {
    const input = el('input', { type: 'checkbox', checked: store.settings[key] ? '' : null });
    const row = el('label', { class: 'row' }, [input, label]);
    input.onchange = () => store.saveSettings({ [key]: input.checked });
    return row;
  };

  const visSelect = el('select', { class: 'entry', style: 'width:auto' });
  for (const [v, label] of [
    ['public', 'Public'], ['unlisted', 'Unlisted'], ['private', 'Followers only'], ['direct', 'Direct'],
  ]) visSelect.append(el('option', { value: v, text: label }));
  visSelect.value = store.settings.defaultVisibility ?? 'public';
  visSelect.onchange = () => store.saveSettings({ defaultVisibility: visSelect.value });

  const sizeInput = el('input', {
    class: 'entry', type: 'number', min: '10', max: '40', style: 'width:90px',
    value: String(store.settings.timelinePageSize ?? 20),
  });
  sizeInput.onchange = () => {
    const n = Math.min(40, Math.max(10, Number(sizeInput.value) || 20));
    sizeInput.value = String(n);
    store.saveSettings({ timelinePageSize: n });
  };

  const dlg = el('div', { class: 'dialog' }, [
    el('div', { class: 'headerbar' }, [
      el('button', { class: 'btn btn-flat btn-circular', text: '✕', onclick: close }),
      el('h1', { text: 'Settings' }),
    ]),
    el('div', { class: 'body' }, [
      toggle('Live updates (streaming)', 'liveUpdates'),
      toggle('Run in background (notifications keep arriving after closing the window)', 'backgroundMode'),
      toggle('Desktop notifications (mentions, favorites, boosts, follows)', 'desktopNotifications'),
      toggle('Always show sensitive media', 'showSensitiveMedia'),
      el('div', { class: 'row' }, [el('span', { class: 'grow', text: 'Default post visibility' }), visSelect]),
      el('div', { class: 'row' }, [el('span', { class: 'grow', text: 'Posts per page (10–40)' }), sizeInput]),
      el('button', {
        class: 'btn', text: 'Quit Slonopotam',
        onclick: () => import('../core/ipc.js').then((m) => m.ipc.appQuit().catch(() => {})),
      }),
      el('div', { class: 'small muted', text: 'Slonopotam 0.1.0 — a Fediverse client.' }),
    ]),
  ]);
  backdrop.append(dlg);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.getElementById('dialog-layer').append(backdrop);
}
