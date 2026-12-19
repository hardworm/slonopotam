// devmock.js — mock of the Tauri IPC surface for browser-based debugging.
// Open http://127.0.0.1:1421/devmock.html  (python3 -m http.server 1421 -d frontend)
//   ?noaccount=1  -> logged out (welcome screen, mock OAuth login flow)
//   ?nostream=1   -> no fake live feed
// Everything lives in memory; reload the tab to reset.

const params = new URLSearchParams(location.search);

// ---------- tiny helpers ----------
const svgAvatar = (text, bg) =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="${bg}"/>` +
    `<text x="60" y="78" font-size="52" text-anchor="middle" fill="#fff" font-family="sans-serif">${text}</text></svg>`);
const svgPhoto = (label, bg) =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="${bg}"/>` +
    `<text x="320" y="220" font-size="40" text-anchor="middle" fill="#ffffffcc" font-family="sans-serif">${label}</text></svg>`);

const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const clone = (v) => structuredClone(v);

// ---------- fake data ----------
const mkAccount = (id, username, displayName, color, extra = {}) => ({
  id, username, acct: username, displayName,
  note: `<p>Mock profile for UI debugging.</p>`,
  url: `https://mockstodon.example/@${username}`,
  avatar: svgAvatar(displayName[0], color), avatarStatic: '',
  header: '', headerStatic: '',
  locked: false, bot: false, discoverable: true, group: false, noindex: null,
  emojis: [], fields: [{ name: 'Pronouns', value: 'they/them', verifiedAt: null }],
  followersCount: 1234, followingCount: 321, statusesCount: 999,
  lastStatusAt: '2026-12-12', createdAt: '2020-01-01T00:00:00.000Z', moved: null,
  ...extra,
});

const alice = mkAccount('a1', 'alice', 'Alice 🐇', '#6f42c1');
const bob = mkAccount('b2', 'bob', 'Bob', '#15803d');
const remote = mkAccount('c3', 'carol', 'Carol (remote)', '#b45309', { acct: 'carol@other.example', url: 'https://other.example/@carol' });

let seq = 100;
const mkStatus = (over = {}) => {
  const id = over.id ?? String(++seq);
  return {
    id, uri: `https://mockstodon.example/users/alice/statuses/${id}`,
    createdAt: ago(Math.random() * 120), editedAt: null,
    content: '<p>Hello world</p>', visibility: 'public', sensitive: false,
    spoilerText: '', language: 'en',
    url: `https://mockstodon.example/@alice/${id}`,
    inReplyToId: null, inReplyToAccountId: null,
    account: alice, reblog: null,
    repliesCount: 0, reblogsCount: 0, favouritesCount: 0,
    reblogged: false, favourited: false, bookmarked: false, muted: false, pinned: false,
    mediaAttachments: [], mentions: [], tags: [], emojis: [],
    poll: null, card: null, application: { name: 'Mockstodon', website: null },
    emojiReactions: [], pleroma: null, reactions: [],
    ...over, id,
  };
};

const stPlain = mkStatus({
  content: '<p>Debugging <a href="#">#slonopotam</a> in a browser — hi <span class="mention"><a href="#">@bob</a></span>!</p>',
  tags: [{ name: 'slonopotam', url: 'https://mockstodon.example/tags/slonopotam' }],
  mentions: [{ id: 'b2', username: 'bob', acct: 'bob', url: 'https://mockstodon.example/@bob' }],
  repliesCount: 3, favouritesCount: 12, reblogsCount: 2,
});
const stMedia = mkStatus({
  content: '<p>Morning view from the window</p>',
  mediaAttachments: [
    { id: 'm1', kind: 'image', url: svgPhoto('photo 1', '#2563eb'), previewUrl: svgPhoto('photo 1', '#2563eb'), remoteUrl: null, description: 'sky over rooftops', blurhash: null },
    { id: 'm2', kind: 'image', url: svgPhoto('photo 2', '#7c3aed'), previewUrl: svgPhoto('photo 2', '#7c3aed'), remoteUrl: null, description: 'cat on the sill', blurhash: null },
  ],
  favouritesCount: 40,
});
const stInner = mkStatus({
  content: '<p>Reblog me! Long posts render fine when the sanitizer lets <b>markup</b> through.</p>',
  account: bob, favouritesCount: 7, repliesCount: 1,
});
const stBoost = mkStatus({ account: bob, reblog: stInner, reblogsCount: 1 });
const stCw = mkStatus({
  spoilerText: 'spoilers — movie ending', sensitive: true,
  content: '<p>And then the rabbit was the detective all along.</p>',
});
const stPoll = mkStatus({
  content: '<p>Which client should we polish next?</p>',
  poll: {
    id: 'p1', expiresAt: null, expired: false, multiple: false,
    votesCount: 57, votersCount: 51, voted: false, ownVotes: [],
    options: [{ title: 'Slonopotam', votesCount: 31 }, { title: 'Mastodon', votesCount: 18 }, { title: 'Both', votesCount: 8 }],
    emojis: [],
  },
});
const stReactions = mkStatus({
  content: '<p>Pleroma-style reactions on a Mastodon view 🐰</p>',
  account: remote,
  emojiReactions: [
    { name: '🐰', count: 4, me: false, url: null, staticUrl: null },
    { name: '❤️', count: 1, me: true, url: null, staticUrl: null },
  ],
});
const stCard = mkStatus({
  content: '<p>Nice write-up on Vala and GTK4</p>',
  card: {
    url: 'https://example.com/post', title: 'GUIs in Vala', description: 'How GTK4 + libadwaita work under the hood.',
    kind: 'link', providerName: 'example.com', providerUrl: 'https://example.com', authorName: 'An Author',
    image: svgPhoto('link card', '#0f766e'), blurhash: null,
  },
});
const stOld1 = mkStatus({ content: '<p>Older item — appears on page 2 after scrolling down.</p>', createdAt: ago(600) });
const stOld2 = mkStatus({ content: '<p>Also page 2. Pagination uses the Link header contract.</p>', createdAt: ago(720) });

const stVideo = mkStatus({
  content: '<p>Clip + audio — must NOT create &lt;video&gt;/&lt;audio&gt; elements (WebKit media stack)</p>',
  mediaAttachments: [
    { id: 'mv1', kind: 'video', url: 'https://mockstodon.example/media/clip.mp4', previewUrl: svgPhoto('video poster', '#dc2626'), remoteUrl: null, description: 'a clip', blurhash: null },
    { id: 'ma1', kind: 'audio', url: 'https://mockstodon.example/media/track.mp3', previewUrl: null, remoteUrl: null, description: 'a track', blurhash: null },
  ],
});
const homePage1 = [stReactions, stMedia, stBoost, stPoll, stPlain, stCw, stCard, stVideo];
const homePage2 = [stOld1, stOld2];

const statuses = new Map([stPlain, stMedia, stBoost, stCw, stPoll, stReactions, stCard, stInner, stOld1, stOld2, stVideo].map((s) => [s.id, s]));

const notifications = [
  { id: 'n5', account: bob, notificationType: 'mention', createdAt: ago(9), status: mkStatus({ content: `<p>@alice look, a ${'<a href="#">#mock</a>'}</p>`, inReplyToId: stPlain.id }) },
  { id: 'n4', account: remote, notificationType: 'favourite', createdAt: ago(20), status: stPlain },
  { id: 'n3', account: bob, notificationType: 'boost', createdAt: ago(35), status: stPlain },
  { id: 'n2', account: remote, notificationType: 'follow', createdAt: ago(50), status: null },
  { id: 'n1', account: mkAccount('d4', 'dave', 'Dave', '#9333ea'), notificationType: 'poll', createdAt: ago(80), status: stPoll },
];

// ---------- state ----------
let settings = { liveUpdates: true, timelinePageSize: 20, defaultVisibility: 'public', defaultLanguage: '', showSensitiveMedia: false, backgroundMode: true, desktopNotifications: true };
let accounts = [];
let active = null;
if (!params.has('noaccount')) { accounts = [aliceAcc()]; active = 'u-alice'; }
function aliceAcc() {
  return { uuid: 'u-alice', instance: 'https://mockstodon.example', backend: 'mastodon', profile: alice };
}
let bookmarks = new Set([stCard.id]);

// ---------- media mock ----------
let mockMediaSeq = 0;
const mockMedia = new Map(); // attachment id -> Attachment
const MOCK_PICKS = [
  ['/mock/photos/sunset.jpg', '/mock/photos/cat.png'],
  ['/mock/clips/ride.mp4'],
  ['/mock/audio/track.mp3'],
];
let mockPickRound = 0;
const MOCK_KIND_BY_EXT = {
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', heic: 'image', avif: 'image', svg: 'image',
  mp4: 'video', m4v: 'video', webm: 'video', ogv: 'video', mov: 'video', avi: 'video',
  mp3: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', wav: 'audio', flac: 'audio', m4a: 'audio', aac: 'audio',
};

const listeners = new Set();
const emit = (payload) => { for (const cb of listeners) cb({ payload }); };

// ---------- command handlers ----------
const findStatus = (id) => statuses.get(id);

function pageFor(kind, param, url) {
  if (kind === 'home') return url ? { items: homePage2, page: { next: null, prev: null } } : { items: homePage1, page: { next: 'mock://page2', prev: null } };
  if (kind === 'bookmarks') return { items: [...bookmarks].map((id) => statuses.get(id)).filter(Boolean), page: { next: null, prev: null } };
  if (kind === 'favourites') return { items: [...statuses.values()].filter((s) => s.favourited), page: { next: null, prev: null } };
  if (kind === 'tag') return { items: [...statuses.values()].filter((s) => (s.tags ?? []).some((t) => t.name === param)), page: { next: null, prev: null } };
  if (kind === 'account') return { items: [...statuses.values()].filter((s) => s.account?.id === param || s.account?.acct === param), page: { next: null, prev: null } };
  return { items: [stPlain, stMedia, stPoll, stCw], page: { next: null, prev: null } }; // public/local
}

const tlCache = new Map();
const handlers = {
  settings_get: () => settings,
  settings_set: ({ settings: s }) => (settings = s),
  accounts_list: () => ({ accounts, active }),
  accounts_add_begin: ({ instance }) => ({
    sessionId: 'mock-session',
    authorizeUrl: `https://${instance || 'mockstodon.example'}/oauth/authorize?mock=1`,
    instanceTitle: 'Mockstodon', instanceVersion: '4.3.0', backend: 'mastodon',
  }),
  accounts_add_finish: ({ code }) => {
    const acc = { uuid: 'u-new', instance: 'https://mockstodon.example', backend: 'mastodon', profile: mkAccount('a1', 'guest', (code || 'guest').slice(0, 8), '#0ea5e9') };
    accounts.push(acc); active = acc.uuid;
    return acc;
  },
  accounts_switch: ({ uuid }) => (active = uuid),
  accounts_remove: ({ uuid }) => {
    accounts = accounts.filter((a) => a.uuid !== uuid);
    if (active === uuid) active = accounts[0]?.uuid ?? null;
  },
  account_fetch: ({ id }) => ([alice, bob, remote].find((a) => a.id === id || a.acct === id) ?? alice),
  relationships_fetch: ({ ids }) => ids.map((id) => ({ id, following: false, followedBy: false, showingReblogs: true, notifying: false, languages: null, blockedBy: false, blocking: false, muting: false, mutingNotifications: false, requested: false, domainBlocking: false, endorsed: false, note: '' })),
  relationship_modify: ({ id, action }) => ({ id, following: action === 'follow', blocking: action === 'block', muting: action === 'mute' }),
  instance_probe: () => ({ title: 'Mockstodon', version: '4.3.0', backend: 'mastodon' }),

  timeline_fetch: ({ kind, param, url }) => {
    const p = pageFor(kind, param, url);
    if (!url) tlCache.set(`${kind}|${param ?? ''}`, p.items);
    return p;
  },
  timeline_cache_fetch: ({ kind, param }) => tlCache.get(`${kind}|${param ?? ''}`) ?? [],

  status_fetch: ({ id }) => {
    const s = findStatus(id) ?? stPlain;
    // Multi-level tree fixture: two ancestors, branching replies under the
    // focused post, deep chains, and an orphan reply to an ancestor.
    const anc1 = mkStatus({ content: '<p>Top of the conversation</p>', account: alice });
    const anc2 = mkStatus({ content: '<p>Reply above the focused post</p>', account: bob, inReplyToId: anc1.id });
    const r1 = mkStatus({ content: '<p>First reply to the post</p>', account: bob, inReplyToId: s.id });
    const r1a = mkStatus({ content: '<p>Reply to the first reply</p>', account: alice, inReplyToId: r1.id });
    const r1a1 = mkStatus({ content: '<p>Third level — must sit under r1a</p>', account: bob, inReplyToId: r1a.id });
    const r1a1a = mkStatus({ content: '<p>Fourth level — indent keeps growing, clamps at 6</p>', account: alice, inReplyToId: r1a1.id });
    const r2 = mkStatus({ content: '<p>Second reply to the post</p>', account: alice, inReplyToId: s.id });
    const r2a = mkStatus({ content: '<p>Reply under the second reply</p>', account: bob, inReplyToId: r2.id });
    const orphan = mkStatus({ content: '<p>Reply to an ancestor — stays at level 0</p>', account: bob, inReplyToId: anc2.id });
    return {
      status: s,
      ancestors: [anc1, anc2],
      descendants: [r1, r2, r1a, orphan, r1a1, r2a, r1a1a],
    };
  },
  status_create: ({ params: p }) => {
    const attachments = (p.mediaIds ?? []).map((id) => mockMedia.get(id)).filter(Boolean);
    const s = mkStatus({
      content: `<p>${(p.status || '').replace(/\n/g, '<br/>')}</p>`,
      spoilerText: p.spoilerText || '', visibility: p.visibility || 'public',
      mediaAttachments: attachments.map(clone),
    });
    statuses.set(s.id, s); homePage1.unshift(s);
    return s;
  },
  status_update: ({ id, params: p }) => { const s = findStatus(id); Object.assign(s, { content: `<p>${(p.status || '').replace(/\n/g, '<br/>')}</p>`, editedAt: new Date().toISOString() }); return s; },
  status_delete: ({ id }) => { statuses.delete(id); return {}; },
  status_favourite: ({ id, on }) => { const s = findStatus(id); s.favourited = on; s.favouritesCount += on ? 1 : -1; return s; },
  status_reblog: ({ id, on }) => { const s = findStatus(id); s.reblogged = on; s.reblogsCount += on ? 1 : -1; return s; },
  status_bookmark: ({ id, on }) => { const s = findStatus(id); s.bookmarked = on; on ? bookmarks.add(id) : bookmarks.delete(id); return s; },
  status_mute_conversation: ({ id, on }) => { const s = findStatus(id); s.muted = on; return s; },
  status_react: ({ id, name, on }) => {
    const s = findStatus(id);
    const r = s.emojiReactions.find((x) => x.name === name);
    if (on && !r) s.emojiReactions.push({ name, count: 1, me: true, url: null, staticUrl: null });
    else if (on) { r.count += 1; r.me = true; }
    else if (r) { r.count -= 1; r.me = false; s.emojiReactions = s.emojiReactions.filter((x) => x.count > 0); }
    return s;
  },
  poll_vote: ({ pollId, choices }) => {
    for (const s of statuses.values()) if (s.poll?.id === pollId) {
      s.poll.voted = true; s.poll.ownVotes = choices; s.poll.votesCount += 1;
      for (const c of choices) s.poll.options[c - 1].votesCount += 1;
      return s.poll;
    }
    return null;
  },

  // media: the file picker (dialog plugin) cycles through fake picks;
  // uploads become mock attachments with SVG previews.
  'plugin:dialog|open': () => clone(MOCK_PICKS[mockPickRound++ % MOCK_PICKS.length]),
  media_upload: ({ path }) => {
    const ext = (path.split('.').pop() ?? '').toLowerCase();
    const kind = MOCK_KIND_BY_EXT[ext] ?? 'image';
    const id = `mock-m${++mockMediaSeq}`;
    const label = path.split('/').pop();
    const a = {
      id, kind,
      url: `https://mockstodon.example/media/${id}`,
      previewUrl: kind === 'image' ? svgPhoto(label, '#2563eb') : (kind === 'video' ? svgPhoto(label, '#dc2626') : ''),
      remoteUrl: null, description: null, blurhash: null,
    };
    mockMedia.set(id, a);
    return a;
  },
  media_update: ({ id, description }) => {
    const a = mockMedia.get(id);
    if (a) a.description = description || null;
    return a ?? { id, kind: 'image', url: '', previewUrl: '', description };
  },

  notifications_fetch: () => ({ items: notifications, page: { next: null, prev: null } }),
  notifications_mark_read: () => ({}),

  search_all: ({ q }) => {
    const ql = q.toLowerCase();
    return {
      accounts: [alice, bob, remote].filter((a) => a.acct.includes(ql) || a.displayName.toLowerCase().includes(ql)),
      statuses: [...statuses.values()].filter((s) => (s.content || '').toLowerCase().includes(ql)),
      hashtags: [...new Set([...statuses.values()].flatMap((s) => (s.tags ?? []).map((t) => t.name)))].filter((t) => t.includes(ql)).map((name) => ({ name, url: '' })),
    };
  },

  streams_subscribe: () => ({}),
  streams_unsubscribe: () => ({}),
  open_external: ({ url }) => (console.log('[devmock] open_external', url)),
  app_quit: () => console.log('[devmock] app_quit'),
};

// ---------- fake live feed ----------
if (!params.has('nostream')) {
  const words = ['Pushing commits', 'Coffee break', 'Live update test', 'Mock streaming works', 'Fixing CSS…'];
  setInterval(() => {
    const s = mkStatus({ content: `<p>📡 ${words[Math.floor(Math.random() * words.length)]} — ${new Date().toLocaleTimeString()}</p>` });
    statuses.set(s.id, s); homePage1.unshift(s);
    emit({ topic: 'user', event: 'update', payload: JSON.stringify(s) });
  }, 9000);
  setInterval(() => {
    const n = { id: `n${Date.now()}`, account: bob, notificationType: 'favourite', createdAt: new Date().toISOString(), status: stPlain };
    emit({ topic: 'user:notification', event: 'notification', payload: JSON.stringify(n) });
  }, 23000);
}

// ---------- the mock itself ----------
window.__TAURI__ = {
  core: {
    invoke: (cmd, args = {}) => {
      const h = handlers[cmd];
      if (!h) { console.warn('[devmock] unhandled command:', cmd, args); return Promise.resolve({}); }
      try { return Promise.resolve(clone(h(args) ?? {})); }
      catch (e) { return Promise.reject({ code: 'mock_error', message: String(e) }); }
    },
  },
  event: {
    listen: (_event, cb) => { listeners.add(cb); return Promise.resolve(() => listeners.delete(cb)); },
  },
};
console.info('[devmock] Tauri IPC mocked — see devmock.js for behavior');
