// Adw.NavigationView analogue: a stack of pages with push/pop/replace,
// animated slide-in, and lifecycle (onShow/onHide/destroy) for views.

class Nav {
  constructor() {
    this.stack = []; // [{ view, pageEl }]
    this.container = document.getElementById('nav-stack');
  }

  get isHome() { return this.stack.length <= 1; }

  push(factory) {
    const view = factory();
    const pageEl = document.createElement('div');
    pageEl.className = 'nav-page';
    pageEl.append(view.el ?? view.render());
    if (this.stack.length > 0) this.stack[this.stack.length - 1].pageEl.classList.add('hidden');
    this.stack.push({ view, pageEl });
    this.container.append(pageEl);
    this.sync();
    if (view.onShow) view.onShow();
    return view;
  }

  /** Reset history (sidebar places, Alt+Home): only `factory` stays. */
  replaceRoot(factory) {
    for (const entry of this.stack.reverse()) {
      if (entry.view.onHide) entry.view.onHide();
      if (entry.view.destroy) entry.view.destroy();
      entry.pageEl.remove();
    }
    this.stack = [];
    this.push(factory);
  }

  back() {
    if (this.stack.length <= 1) return;
    const top = this.stack.pop();
    if (top.view.onHide) top.view.onHide();
    if (top.view.destroy) top.view.destroy();
    top.pageEl.remove();
    this.sync();
    const prev = this.stack[this.stack.length - 1];
    if (prev.view.onShow) prev.view.onShow();
  }

  current() {
    return this.stack.length ? this.stack[this.stack.length - 1].view : null;
  }

  sync() {
    this.stack.forEach((entry, i) => {
      entry.pageEl.classList.toggle('pushed', i > 0);
      entry.pageEl.classList.toggle('hidden', i !== this.stack.length - 1);
    });
    document.dispatchEvent(new CustomEvent('nav-changed'));
  }
}

export const nav = new Nav();

// Alt+Backspace = back, Alt+Home = back to root.
window.addEventListener('keydown', (e) => {
  if (e.altKey && (e.key === 'Backspace')) { e.preventDefault(); nav.back(); }
  if (e.altKey && e.key === 'Home') { e.preventDefault(); window.dispatchEvent(new CustomEvent('go-home')); }
});
