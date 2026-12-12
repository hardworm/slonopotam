// Dialogs.NewAccount analogue: instance -> OAuth in browser -> paste code.

import { el, toast, confirmDialog } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { store } from '../core/store.js';

export function openAddAccountDialog() {
  const backdrop = el('div', { class: 'dialog-backdrop' });
  const close = () => backdrop.remove();

  const instanceEntry = el('input', { class: 'entry', placeholder: 'mastodon.social', autocapitalize: 'off', spellcheck: 'false' });
  const infoBox = el('div', { class: 'small muted' });
  const codeEntry = el('textarea', { class: 'entry hidden', placeholder: 'Paste the authorization code here', style: 'min-height:90px' });
  const beginBtn = el('button', { class: 'btn btn-suggested', text: 'Authorize in browser' });
  const finishBtn = el('button', { class: 'btn btn-suggested hidden', text: 'Complete login' });

  let session = null;

  beginBtn.onclick = async () => {
    beginBtn.disabled = true;
    infoBox.textContent = 'Contacting instance…';
    try {
      const res = await ipc.accountsAddBegin(instanceEntry.value.trim());
      session = res.sessionId;
      infoBox.textContent =
        `${res.instanceTitle} (${res.backend} ${res.instanceVersion}). ` +
        'The authorization page was opened in your browser. Approve access, copy the code, paste it below.';
      ipc.openExternal(res.authorizeUrl).catch(() => {});
      codeEntry.classList.remove('hidden');
      finishBtn.classList.remove('hidden');
      beginBtn.classList.add('hidden');
      codeEntry.focus();
    } catch (e) {
      infoBox.textContent = '';
      toast(unwrapError(e).message);
    } finally {
      beginBtn.disabled = false;
    }
  };

  finishBtn.onclick = async () => {
    if (!session) return;
    finishBtn.disabled = true;
    try {
      const account = await ipc.accountsAddFinish(session, codeEntry.value.trim());
      close();
      await store.refreshAccounts();
      window.dispatchEvent(new CustomEvent('account-switched'));
      toast(`Logged in as @${account.profile.acct}`);
    } catch (e) {
      finishBtn.disabled = false;
      toast(unwrapError(e).message);
    }
  };

  const body = el('div', { class: 'composer-body' }, [
    el('div', { text: 'Enter your instance domain (mastodon.social, fosstodon.org, …):' }),
    instanceEntry,
    infoBox,
    codeEntry,
    el('div', { class: 'row' }, [el('div', { class: 'grow' }), beginBtn, finishBtn]),
  ]);

  const dlg = el('div', { class: 'dialog' }, [
    el('div', { class: 'headerbar' }, [
      el('button', { class: 'btn btn-flat btn-circular', text: '✕', onclick: close }),
      el('h1', { text: 'Add account' }),
    ]),
    el('div', { class: 'body' }, [body]),
  ]);
  backdrop.append(dlg);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.getElementById('dialog-layer').append(backdrop);
  instanceEntry.focus();
}

export async function confirmRemoveAccount(uuid, label) {
  if (!await confirmDialog('Remove account?', `Sign out of ${label}? Tokens will be revoked.`, 'Remove')) return false;
  await store.removeAccount(uuid);
  return true;
}
