// Dialogs.Composer: text + CW + visibility + media attachments.
// Opens as a modal dialog. Media flow: native file picker (dialog plugin)
// -> per-file upload via `media_upload` (Rust reads the bytes) -> the
// returned attachment ids go into `status_create` as `media_ids[]`.

import { el, toast, spinner } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { store } from '../core/store.js';

const VISIBILITIES = [
  ['public', 'Public — visible to everyone'],
  ['unlisted', 'Unlisted — not shown in public feeds'],
  ['private', 'Followers only'],
  ['direct', 'Direct mention'],
];

const MAX_CHARS = 500;
// Mastodon caps attachments at 4; keep in sync with mime_for_ext() in
// src-tauri/src/net/endpoints/media.rs.
const MAX_MEDIA = 4;
const MEDIA_EXTS = [
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'avif', 'svg',
  'mp4', 'm4v', 'webm', 'ogv', 'mov', 'avi',
  'mp3', 'ogg', 'oga', 'opus', 'wav', 'flac', 'm4a', 'aac',
];

const KIND_ICON = { image: '🖼️', video: '🎬', gifv: '🎬', audio: '🎵' };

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
  const sendBtn = el('button', { class: 'btn btn-suggested' });
  const sendLabel = () => (
    uploadingCount() ? 'Uploading…' : visSelect.value === 'direct' ? 'Send' : 'Post'
  );
  const refreshSend = () => {
    sendBtn.textContent = sendLabel();
    sendBtn.disabled = uploadingCount() > 0;
  };
  visSelect.onchange = refreshSend;

  // ---------- media attachments ----------
  // Pending uploads live here: { id, kind, url, previewUrl, description,
  // uploading, name }. `id` is null until the instance confirms the upload.
  const media = [];
  const uploadingCount = () => media.filter((m) => m.uploading).length;
  const mediaStrip = el('div', { class: 'composer-media hidden' });

  const mediaBtn = el('button', {
    class: 'btn btn-flat',
    text: '📎',
    title: 'Add media (images, video, audio)',
  });
  mediaBtn.onclick = pickAndUpload;

  async function pickAndUpload() {
    const room = MAX_MEDIA - media.length;
    if (room <= 0) {
      toast(`Up to ${MAX_MEDIA} attachments per post`);
      return;
    }
    let paths;
    try {
      paths = await ipc.mediaPick({
        multiple: true,
        title: 'Add media',
        filters: [{ name: 'Media', extensions: MEDIA_EXTS }],
      });
    } catch (e) {
      toast(unwrapError(e).message);
      return;
    }
    if (!paths) return; // cancelled
    const list = Array.isArray(paths) ? paths : [paths];
    for (const p of list.slice(0, room)) await addMedia(p);
    if (list.length > room) toast(`Only the first ${room} were added`);
  }

  async function addMedia(path) {
    const name = path.split('/').pop() || path;
    const entry = { id: null, kind: 'image', url: '', previewUrl: '', description: null, uploading: true, name };
    media.push(entry);
    const row = renderMediaRow(entry);
    mediaStrip.append(row);
    mediaStrip.classList.remove('hidden');
    refreshSend();
    try {
      const a = await ipc.mediaUpload(path, null);
      Object.assign(entry, {
        id: a.id,
        kind: a.kind,
        url: a.url,
        previewUrl: a.previewUrl ?? '',
        description: a.description ?? null,
        uploading: false,
      });
      row.replaceWith(renderMediaRow(entry));
    } catch (e) {
      media.splice(media.indexOf(entry), 1);
      row.remove();
      toast(`Upload failed (${name}): ${unwrapError(e).message}`);
    }
    if (!media.length) mediaStrip.classList.add('hidden');
    refreshSend();
  }

  function renderMediaRow(entry) {
    let thumb;
    if (entry.uploading) {
      thumb = el('div', { class: 'thumb' }, [spinner()]);
    } else if (entry.kind === 'image' && (entry.previewUrl || entry.url)) {
      thumb = el('img', { class: 'thumb', src: entry.previewUrl || entry.url, alt: entry.description ?? '' });
    } else {
      thumb = el('div', { class: 'thumb', text: KIND_ICON[entry.kind] ?? '📎' });
    }

    const altInput = el('input', {
      class: 'entry alt-input hidden',
      placeholder: 'Describe for accessibility…',
      value: entry.description ?? '',
    });
    const commitAlt = async () => {
      const v = altInput.value.trim();
      if (v === (entry.description ?? '')) return;
      try {
        await ipc.mediaUpdate(entry.id, v);
        entry.description = v || null;
        meta.textContent = v ? `ALT: ${v}` : 'No alt text';
        toast('Alt text saved');
      } catch (e) {
        altInput.value = entry.description ?? '';
        toast(unwrapError(e).message);
      }
    };
    altInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); commitAlt(); }
    });
    altInput.addEventListener('blur', commitAlt);

    const meta = el('div', {
      class: 'm-meta',
      text: entry.uploading ? 'Uploading…' : (entry.description ? `ALT: ${entry.description}` : 'No alt text'),
    });
    const altBtn = el('button', { class: 'btn btn-flat', text: 'ALT', title: 'Alt text (description)' });
    altBtn.disabled = entry.uploading;
    altBtn.onclick = () => {
      altInput.classList.toggle('hidden');
      if (!altInput.classList.contains('hidden')) altInput.focus();
    };
    const removeBtn = el('button', { class: 'btn btn-flat btn-destructive', text: '✕', title: 'Remove attachment' });
    removeBtn.onclick = () => {
      // Unused uploads are garbage-collected by the instance; nothing to
      // call here.
      media.splice(media.indexOf(entry), 1);
      row.remove();
      if (!media.length) mediaStrip.classList.add('hidden');
      refreshSend();
    };

    const row = el('div', { class: 'media-row' }, [
      thumb,
      el('div', { class: 'm-info' }, [
        el('div', { class: 'm-name', text: entry.name, title: entry.name }),
        meta,
      ]),
      altBtn,
      removeBtn,
      altInput,
    ]);
    return row;
  }

  function updateCounter() {
    const len = [...textarea.value].length + [...cwEntry.value].length;
    counter.textContent = `${len}/${MAX_CHARS}`;
    counter.classList.toggle('over', len > MAX_CHARS);
  }
  textarea.addEventListener('input', updateCounter);
  cwEntry.addEventListener('input', updateCounter);
  updateCounter();
  refreshSend();

  sendBtn.onclick = async () => {
    const text = textarea.value.trim();
    const cw = cwEntry.value.trim();
    if (!text && !cw && !media.length) return;
    if (uploadingCount()) return; // still uploading — button is disabled anyway
    sendBtn.disabled = true;
    try {
      await ipc.statusCreate({
        status: text,
        spoilerText: cw || null,
        visibility: visSelect.value,
        inReplyToId: inReplyTo?.id ?? null,
        language: null,
        mediaIds: media.map((m) => m.id),
      });
      close();
      toast(inReplyTo ? 'Reply posted' : 'Post published');
    } catch (e) {
      sendBtn.disabled = false;
      refreshSend();
      toast(unwrapError(e).message);
    }
  };

  const body = el('div', { class: 'composer-body' }, [
    inReplyTo ? el('div', { class: 'composer-reply-hint', text: `Reply to @${inReplyTo.acct}` }) : null,
    textarea,
    cwEntry,
    mediaStrip,
    el('div', { class: 'composer-toolbar' }, [
      mediaBtn,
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