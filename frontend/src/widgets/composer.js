// Dialogs.Composer analogue (text+CW+visibility for now; media/poll/quote
// come in M4+). Opens as a modal dialog.

import { el, toast } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { store } from '../core/store.js';

const VISIBILITIES = [
  ['public', 'Public — visible to everyone'],
  ['unlisted', 'Unlisted — not shown in public feeds'],
  ['private', 'Followers only'],
  ['direct', 'Direct mention'],
];

const MAX_CHARS = 500;

export function openComposer({ inReplyTo = null } = {}) {
  const backdrop = el('div', { class: 'dialog-backdrop' });
  const close = () => backdrop.remove();

  const textarea = el('textarea', { class: 'entry', placeholder: inReplyTo ? `Reply to @${inReplyTo.acct}…` : "What's on your mind?" });

  const cwToggle = el('button', { class: 'btn', text: 'CW', title: 'Content warning' });
  const cwEntry = el('input', { class: 'entry hidden', placeholder: 'Content warning' });
  cwToggle.onclick = () => {
    cwEntry.classList.toggle('hidden');
    cwToggle.classList.toggle('btn-suggested');
    if (cwEntry.classList.contains('hidden')) cwEntry.value = '';
    updateCounter();
  };

  const visSelect = el('select', { class: 'entry', style: 'width:auto' });
  let visibilities = VISIBILITIES;
  if (inReplyTo && ['private', 'direct'].includes(inReplyTo.visibility)) {
    // cannot open up the privacy of the post being replied to
    visibilities = VISIBILITIES.filter(([v]) => v === inReplyTo.visibility);
  }
  for (const [v, label] of visibilities) visSelect.append(el('option', { value: v, text: label }));
  visSelect.value = inReplyTo?.visibility ?? store.settings.defaultVisibility ?? 'public';

  const counter = el('span', { class: 'char-counter' });
  const sendBtn = el('button', { class: 'btn btn-suggested', text: visSelect.value === 'direct' ? 'Send' : 'Post' });
  visSelect.onchange = () => { sendBtn.textContent = visSelect.value === 'direct' ? 'Send' : 'Post'; };

  function updateCounter() {
    const len = [...textarea.value].length + [...cwEntry.value].length;
    counter.textContent = `${len}/${MAX_CHARS}`;
    counter.classList.toggle('over', len > MAX_CHARS);
  }
  textarea.addEventListener('input', updateCounter);
  cwEntry.addEventListener('input', updateCounter);
  updateCounter();

  sendBtn.onclick = async () => {
    const text = textarea.value.trim();
    if (!text && !cwEntry.value.trim()) return;
    sendBtn.disabled = true;
    try {
      await ipc.statusCreate({
        status: text,
        spoilerText: cwEntry.value.trim() || null,
        visibility: visSelect.value,
        inReplyToId: inReplyTo?.id ?? null,
        language: null,
      });
      close();
      toast(inReplyTo ? 'Reply posted' : 'Post published');
    } catch (e) {
      sendBtn.disabled = false;
      toast(unwrapError(e).message);
    }
  };

  const body = el('div', { class: 'composer-body' }, [
    inReplyTo ? el('div', { class: 'composer-reply-hint', text: `Reply to @${inReplyTo.acct}` }) : null,
    textarea,
    cwEntry,
    el('div', { class: 'composer-toolbar' }, [
      cwToggle,
      visSelect,
      el('div', { class: 'grow' }),
      counter,
      sendBtn,
    ]),
  ]);

  const dlg = el('div', { class: 'dialog' }, [
    el('div', { class: 'headerbar' }, [
      el('button', { class: 'btn btn-flat btn-circular', text: '✕', onclick: close }),
      el('h1', { text: inReplyTo ? 'New reply' : 'New post' }),
    ]),
    el('div', { class: 'body' }, [body]),
  ]);
  backdrop.append(dlg);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.getElementById('dialog-layer').append(backdrop);
  textarea.focus();
  // Ctrl+Enter commits.
  backdrop.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') sendBtn.click();
  });
}
