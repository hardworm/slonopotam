// Sanitized rendering of Fediverse post HTML.
// Strict allowlist: any other tag/attribute is dropped.

import { nav } from './nav.js';
import { ipc } from './ipc.js';

const ALLOWED_TAGS = new Set(['A', 'BR', 'P', 'SPAN', 'EM', 'STRONG', 'B', 'I', 'CODE', 'PRE', 'DEL', 'BLOCKQUOTE', 'IMG', 'UL', 'OL', 'LI']);
const ALLOWED_ATTRS = {
  A: ['href', 'class'],
  IMG: ['src', 'class', 'alt', 'title'],
  SPAN: ['class'],
};

function sanitizeElement(node) {
  for (const child of [...node.children]) {
    if (!ALLOWED_TAGS.has(child.tagName)) {
      // unwrap unknown tags but keep their text
      child.replaceWith(document.createTextNode(child.textContent));
      continue;
    }
    const allowed = ALLOWED_ATTRS[child.tagName] ?? [];
    for (const attr of [...child.attributes]) {
      if (!allowed.includes(attr.name)) child.removeAttribute(attr.name);
    }
    if (child.tagName === 'A') {
      const href = child.getAttribute('href') || '';
      if (!/^https?:/i.test(href)) child.removeAttribute('href');
      child.setAttribute('rel', 'noopener noreferrer');
    }
    if (child.tagName === 'IMG') {
      const src = child.getAttribute('src') || '';
      // custom emoji: only https images
      if (!/^https?:/i.test(src)) child.remove();
      else child.classList.add('custom-emoji');
    }
    sanitizeElement(child);
  }
}

/** Parse post content HTML into a safe fragment. */
export function renderMarkup(html) {
  const doc = new DOMParser().parseFromString(`<div>${html ?? ''}</div>`, 'text/html');
  const root = doc.body.firstChild;
  sanitizeElement(root);
  const frag = document.createDocumentFragment();
  while (root.firstChild) frag.append(root.firstChild);
  return frag;
}

/**
 * Handles clicks on mentions/hashtags internally and everything else in the
 * system browser — external links always leave the webview.
 */
export function attachLinkHandler(container) {
  container.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const href = a.getAttribute('href') || '';
    const text = a.textContent.trim();
    if (a.classList.contains('hashtag')) {
      const tag = text.replace(/^#/, '');
      if (tag) import('../views/hashtag.js').then((m) => nav.push(() => new m.HashtagView(tag)));
    } else if (a.classList.contains('mention')) {
      const acct = text.replace(/^@/, '');
      if (acct) import('../views/profile.js').then((m) => nav.push(() => new m.ProfileView(acct)));
    } else if (href) {
      ipc.openExternal(href).catch(() => {});
    }
  });
}
