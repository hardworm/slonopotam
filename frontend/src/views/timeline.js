// Timeline view: infinite scroll (Link header pagination),
// live stream subscription with an insert queue, pull-to-refresh via
// header button + Ctrl+R.

import { BaseView } from './base.js';
import { el, toast } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';
import { store } from '../core/store.js';

export class TimelineView extends BaseView {
  /**
   * opts: { chrome, fetcher(items+page), makeItem(status)->HTMLElement,
   *         streamTopic, insertTop }
   * `fetcher(url|null) -> { items, page: {next, prev} }`
   */
  constructor(title, opts) {
    super(title, opts);
    this.opts = opts;
    this.items = [];          // entity objects in display order
    this.nodes = new Map();   // entity id -> DOM node
    this.pageNext = null;
    this.firstLoaded = false;
    this.loading = false;
    this.queue = [];          // live entities while user is scrolled away
    this.pill = null;

    this.listEl = el('div', { class: 'timeline-list' });
    this.sentinel = el('div', { style: 'height:1px' });
    this.scrollEl.append(this.listEl, this.sentinel);

    this.observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) this.loadMore();
    }, { root: this.scrollEl, rootMargin: '300px' });
    this.observer.observe(this.sentinel);

    this._onStream = (e) => this.onStreamEvent(e.detail);
    this._onSwitch = () => { this.reset(); this.onShow(); };
    window.addEventListener('stream', this._onStream);
    window.addEventListener('account-switched', this._onSwitch);
  }

  async onShow() {
    super.onShow();
    if (!this.firstLoaded) await this.loadFirst();
    this.subscribe();
  }

  onHide() {
    super.onHide();
    this.unsubscribe();
  }

  destroy() {
    this.unsubscribe();
    this.observer.disconnect();
    window.removeEventListener('stream', this._onStream);
    window.removeEventListener('account-switched', this._onSwitch);
  }

  reset() {
    this.items = [];
    this.nodes.clear();
    this.pageNext = null;
    this.firstLoaded = false;
    this.queue = [];
    this.showingCache = false;
    this.listEl.replaceChildren();
    this.removePill();
  }

  refresh() {
    this.reset();
    return this.loadFirst().then(() => this.restoreContent());
  }

  async loadFirst() {
    if (this.loading) return;
    this.loading = true;
    if (!this.firstLoaded && this.items.length === 0) {
      this.setLoading();
      // Instant paint from the Rust-side disk cache while the network
      // request is still in flight; the live page replaces it right after.
      if (this.opts.cacheKey) {
        try {
          const cached = await ipc.timelineCacheFetch(this.opts.cacheKey.kind, this.opts.cacheKey.param);
          if (cached?.length && !this.firstLoaded && this.items.length === 0) {
            this.insertItems(cached, 'bottom');
            this.showingCache = true;
            this.restoreContent();
          }
        } catch { /* no cache — spinner as usual */ }
      }
    }
    try {
      const res = await this.opts.fetcher(null);
      if (this.showingCache) {
        this.showingCache = false;
        this.items = [];
        this.nodes.clear();
        this.listEl.replaceChildren();
      }
      this.firstLoaded = true;
      this.pageNext = res.page?.next ?? null;
      this.insertItems(res.items, 'bottom');
      this.restoreContent();
      if (res.items.length === 0) {
        this.setEmpty('Nothing here yet', 'New posts will show up here.', null, null);
      }
    } catch (e) {
      const err = unwrapError(e);
      this.restoreContent();
      if (!this.firstLoaded) this.setError(err, () => this.refresh());
      else toast(err.message);
    } finally {
      this.loading = false;
    }
  }

  async loadMore() {
    if (this.loading || !this.firstLoaded || !this.pageNext) return;
    this.loading = true;
    try {
      const res = await this.opts.fetcher(this.pageNext);
      this.pageNext = res.page?.next ?? null;
      this.insertItems(res.items, 'bottom');
    } catch (e) {
      toast(unwrapError(e).message);
    } finally {
      this.loading = false;
    }
  }

  insertItems(items, where) {
    for (const item of items) {
      const id = this.itemId(item);
      if (this.nodes.has(id)) continue;
      const node = this.opts.makeItem(item);
      node.dataset.entityId = id;
      this.nodes.set(id, node);
      if (where === 'top') this.listEl.prepend(node);
      else this.listEl.append(node);
      this.items.push(item);
    }
  }

  itemId(item) { return item.id; }

  replaceItem(item) {
    const id = this.itemId(item);
    const old = this.nodes.get(id);
    if (!old) return;
    const node = this.opts.makeItem(item);
    node.dataset.entityId = id;
    this.nodes.set(id, node);
    old.replaceWith(node);
    const idx = this.items.findIndex((x) => this.itemId(x) === id);
    if (idx >= 0) this.items[idx] = item;
  }

  removeItem(id) {
    const node = this.nodes.get(id);
    if (node) node.remove();
    this.nodes.delete(id);
    this.items = this.items.filter((x) => this.itemId(x) !== id);
    const q = this.queue.findIndex((x) => this.itemId(x) === id);
    if (q >= 0) this.queue.splice(q, 1);
  }

  // ---- live stream ----

  subscribe() {
    if (!this.opts.streamTopic || !store.settings.liveUpdates) return;
    if (this.subscribed) return;
    this.subscribed = true;
    ipc.streamsSubscribe(this.opts.streamTopic).catch(() => { this.subscribed = false; });
  }

  unsubscribe() {
    if (!this.subscribed) return;
    this.subscribed = false;
    ipc.streamsUnsubscribe(this.opts.streamTopic).catch(() => {});
  }

  onStreamEvent(evt) {
    if (!this.opts.streamTopic || evt.topic !== this.opts.streamTopic || this._hidden) return;
    let entity = null;
    try { entity = JSON.parse(evt.payload); } catch { return; }
    if (!entity || !entity.id) return;

    switch (evt.event) {
      case 'update':
        if (this.nodes.has(entity.id)) this.replaceItem(entity);
        else this.queueOrInsert(entity);
        break;
      case 'status.update':
        if (this.nodes.has(entity.id)) this.replaceItem(entity);
        break;
      case 'delete':
        this.removeItem(entity.id);
        break;
      case 'filters_changed':
        this.refresh();
        break;
      default:
        this.onCustomStreamEvent(evt, entity);
    }
  }

  onCustomStreamEvent() {}

  queueOrInsert(entity) {
    // If the user scrolled away, don't jump the content.
    if (this.scrollEl.scrollTop > 150) {
      this.queue.push(entity);
      this.showPill();
    } else {
      this.insertItems([entity], 'top');
    }
  }

  showPill() {
    if (this.pill) { this.pill.textContent = `View ${this.queue.length} new posts`; return; }
    this.pill = el('button', { class: 'new-posts-pill' });
    this.pill.textContent = `View ${this.queue.length} new posts`;
    this.pill.onclick = () => {
      this.scrollEl.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        this.insertItems(this.queue.reverse(), 'top');
        this.queue = [];
        this.removePill();
      }, 250);
    };
    this.el.append(this.pill);
  }

  removePill() {
    if (this.pill) { this.pill.remove(); this.pill = null; }
  }
}
