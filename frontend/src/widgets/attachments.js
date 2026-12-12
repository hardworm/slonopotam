// Attachment grid: homogeneous media grid with a
// sensitive-content spoiler (settings.showSensitiveMedia).

import { el } from '../core/util.js';
import { ipc } from '../core/ipc.js';

export function renderAttachments(attachments, sensitiveCover) {
  const list = (attachments ?? []).filter((a) =>
    ['image', 'video', 'gifv', 'audio'].includes(a.kind));
  if (!list.length) return el('div', { class: 'hidden' });

  const grid = el('div', { class: `attachments n${Math.min(list.length, 4)}` });
  for (const a of list) {
    const wrap = el('div', { class: 'attachment-wrap' });
    let media;
    if (a.kind === 'video' || a.kind === 'gifv') {
      // No inline <video>: WebKitGTK's media stack (GStreamer) is not
      // reliably available inside the AppImage and taking it down takes the
      // whole window with it. Poster + click opens the clip externally.
      media = el('div', { class: 'media-poster' });
      if (a.previewUrl) media.append(el('img', { src: a.previewUrl, alt: a.description ?? '', loading: 'lazy' }));
      media.append(el('span', { class: 'play-badge', text: '▶' }));
      media.onclick = (e) => {
        e.stopPropagation();
        ipc.openExternal(a.url).catch(() => {});
      };
    } else if (a.kind === 'audio') {
      media = el('button', { class: 'audio-card', text: '🔊 Play audio' });
      media.onclick = (e) => {
        e.stopPropagation();
        ipc.openExternal(a.url).catch(() => {});
      };
    } else {
      media = el('img', { src: a.previewUrl || a.url, alt: a.description ?? '', loading: 'lazy' });
      media.onclick = (e) => {
        e.stopPropagation();
        ipc.openExternal(a.url).catch(() => {});
      };
    }
    wrap.append(media);
    if (sensitiveCover) {
      let covered = true;
      const cover = el('button', { class: 'sensitive-cover', text: '⚠ Sensitive content — show' });
      cover.onclick = (e) => {
        e.stopPropagation();
        covered = !covered;
        cover.classList.toggle('hidden', !covered);
      };
      wrap.append(cover);
    }
    grid.append(wrap);
  }
  return grid;
}
