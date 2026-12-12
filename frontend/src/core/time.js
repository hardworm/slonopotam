// Relative timestamps ("5m") with a global 60s refresh tick.

const timeEls = new Set();

export function relTime(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString();
}

export function bindTime(node, iso) {
  node.dataset.iso = iso;
  node.title = new Date(iso).toLocaleString();
  node.textContent = relTime(iso);
  timeEls.add(node);
}

setInterval(() => {
  for (const node of timeEls) {
    if (!node.isConnected) { timeEls.delete(node); continue; }
    node.textContent = relTime(node.dataset.iso);
  }
}, 60_000);
