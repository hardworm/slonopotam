// Small DOM helpers + toasts (AdwToast analogue).

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function toast(message) {
  const layer = document.getElementById('toast-layer');
  const t = el('div', { class: 'toast', text: message });
  layer.append(t);
  setTimeout(() => {
    t.classList.add('leaving');
    setTimeout(() => t.remove(), 300);
  }, 3200);
}

export function confirmDialog(title, body, confirmLabel = 'Yes') {
  return new Promise((resolve) => {
    const backdrop = el('div', { class: 'dialog-backdrop' });
    const dlg = el('div', { class: 'dialog' }, [
      el('div', { class: 'headerbar' }, [el('h1', { text: title })]),
      el('div', { class: 'body' }, [
        el('div', { text: body }),
        el('div', { class: 'row' }, [
          el('div', { class: 'grow' }),
          el('button', {
            class: 'btn', text: 'Cancel',
            onclick: () => { backdrop.remove(); resolve(false); },
          }),
          el('button', {
            class: 'btn btn-destructive', text: confirmLabel,
            onclick: () => { backdrop.remove(); resolve(true); },
          }),
        ]),
      ]),
    ]);
    backdrop.append(dlg);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) { backdrop.remove(); resolve(false); } });
    document.getElementById('dialog-layer').append(backdrop);
  });
}

export function statusMessage(title, subtitle, actionLabel, onAction) {
  const box = el('div', { class: 'status-message' }, [
    el('div', { class: 'title', text: title }),
    subtitle ? el('div', { text: subtitle }) : null,
    actionLabel ? el('button', { class: 'btn btn-suggested', text: actionLabel, onclick: onAction }) : null,
  ]);
  return box;
}

export function spinner() {
  return el('div', { class: 'spinner' });
}

export function initials(name) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
