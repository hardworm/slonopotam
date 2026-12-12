// Thread view: ancestors + focused post + descendants rendered as a
// reply TREE: every response sits directly under its parent, indented
// per depth (slonopotam's own tree layout).

import { BaseView } from './base.js';
import { el } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { renderStatus } from '../widgets/status.js';
import { toast } from '../core/util.js';

/** Indent is capped so deep chains don't run off-screen; deeper replies
 *  clamp to the last level but still stay under their parent. */
const MAX_DEPTH = 6;

export class ThreadView extends BaseView {
  constructor(statusId) {
    super('Thread');
    this.statusId = statusId;
    this.headerActions.append(
      el('button', {
        class: 'btn btn-suggested', text: 'Reply',
        onclick: () => import('../widgets/composer.js').then((m) =>
          m.openComposer({ inReplyTo: this.replyTarget() })),
      }),
    );
  }

  replyTarget() {
    const node = this.scrollEl.querySelector('.status.thread-root');
    if (!node) return null;
    return { id: this.statusId, acct: node.querySelector('.status-byline .acct')?.textContent?.slice(1), visibility: null };
  }

  onShow() {
    this.setLoading();
    ipc.statusFetch(this.statusId)
      .then((data) => {
        this.restoreContent();
        this.scrollEl.replaceChildren();
        for (const s of data.ancestors) this.scrollEl.append(renderStatus(s, { ancestor: true }));
        this.scrollEl.append(renderStatus(data.status, { detail: true }));
        this.appendDescendantTree(data.descendants);
        if (data.status.account?.acct) this.title = `Thread by @${data.status.account.acct}`;
        this.header.querySelector('h1').textContent = this.title;
      })
      .catch((e) => this.setError(unwrapError(e), () => this.onShow()));
  }

  /** Flat `/context` descendants -> tree rows: DFS from the focused post,
   *  each reply immediately after its parent, indented by depth. */
  appendDescendantTree(descendants) {
    const children = new Map();
    for (const s of descendants) {
      if (!s.inReplyToId) continue; // parent may be the focused post, an
      // ancestor, or another descendant — keying is unconditional, DFS decides.
      if (!children.has(s.inReplyToId)) children.set(s.inReplyToId, []);
      children.get(s.inReplyToId).push(s);
    }

    const seen = new Set();
    const visit = (s, depth) => {
      if (seen.has(s.id)) return; // cycle guard
      seen.add(s.id);
      const node = el('div', { class: 'thread-node' });
      if (depth > 0) {
        node.classList.add('nested');
        node.style.setProperty('--td', String(Math.min(depth, MAX_DEPTH)));
      }
      node.append(renderStatus(s));
      this.scrollEl.append(node);
      for (const child of children.get(s.id) ?? []) visit(child, depth + 1);
    };

    // Replies to the focused post start the tree; replies to ancestors or
    // anything else unreachable hang at level 0 in chronological order.
    for (const s of children.get(this.statusId) ?? []) visit(s, 1);
    for (const s of descendants) visit(s, 0);
  }
}
