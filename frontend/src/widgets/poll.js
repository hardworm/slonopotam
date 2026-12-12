// Poll display and voting.

import { el, toast } from '../core/util.js';
import { ipc, unwrapError } from '../core/ipc.js';

export function renderPoll(poll) {
  const box = el('div', { class: 'poll' });
  const total = poll.votesCount ?? 0;
  const own = new Set(poll.ownVotes ?? []);
  const closed = poll.expired || poll.voted;

  const selected = new Set();
  const optionNodes = [];

  poll.options.forEach((opt, idx) => {
    const votes = opt.votesCount ?? 0;
    const pct = total ? Math.round((votes / total) * 100) : 0;
    const showResults = closed || own.size > 0;
    const node = el('div', { class: 'poll-option' }, [
      showResults ? el('div', { class: 'bar', style: `width:${pct}%` }) : null,
      el('span', { class: 'grow', text: opt.title }),
      showResults ? el('span', { class: 'muted small', text: `${votes} · ${pct}%` }) : null,
      own.has(idx) ? el('span', { text: '✓' }) : null,
    ]);
    if (!closed) {
      node.onclick = (e) => {
        e.stopPropagation();
        if (poll.multiple) {
          if (selected.has(idx)) selected.delete(idx); else selected.add(idx);
        } else {
          selected.clear();
          selected.add(idx);
        }
        optionNodes.forEach((n, i) => n.style.outline = selected.has(i) ? '2px solid var(--accent)' : 'none');
        voteBtn.classList.toggle('hidden', selected.size === 0);
      };
    }
    optionNodes.push(node);
    box.append(node);
  });

  const voteBtn = el('button', { class: 'btn btn-suggested hidden', style: 'align-self:flex-start', text: 'Vote' });
  voteBtn.onclick = (e) => {
    e.stopPropagation();
    ipc.pollVote(poll.id, [...selected])
      .then(() => {
        // results arrive with the next status update / refresh
        toast('Vote recorded');
        box.remove();
      })
      .catch((err) => toast(unwrapError(err).message));
  };
  box.append(voteBtn);

  const voters = poll.votersCount ?? total;
  box.append(el('div', {
    class: 'poll-meta',
    text: `${voters} vote${voters === 1 ? '' : 's'}${poll.expiresAt && !poll.expired ? ` · ends ${new Date(poll.expiresAt).toLocaleDateString()}` : ''}${poll.multiple ? ' · multiple choice' : ''}`,
  }));
  return box;
}
