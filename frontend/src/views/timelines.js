// Thin TimelineView subclasses — one per timeline kind (Home/Local/...,
// each only sets the API path + stream topic).

import { TimelineView } from './timeline.js';
import { ipc } from '../core/ipc.js';
import { renderStatus } from '../widgets/status.js';

const statusFetcher = (kind, param) => (url) => ipc.timelineFetch(kind, param, url);
const optsFor = (kind, param, streamTopic) => ({
  fetcher: statusFetcher(kind, param),
  makeItem: (s) => renderStatus(s),
  streamTopic,
  cacheKey: { kind, param: param ?? null },
});

export class HomeTimeline extends TimelineView {
  constructor() {
    super('Home', optsFor('home', null, 'user'));
  }
}

export class LocalTimeline extends TimelineView {
  constructor() {
    super('Local', optsFor('public', 'local', 'public:local'));
  }
}

export class FederatedTimeline extends TimelineView {
  constructor() {
    super('Federated', optsFor('public', null, 'public'));
  }
}

export class BookmarksView extends TimelineView {
  constructor() {
    super('Bookmarks', optsFor('bookmarks', null, null));
  }
}

export class FavouritesView extends TimelineView {
  constructor() {
    super('Favorites', optsFor('favourites', null, null));
  }
}

export class HashtagView extends TimelineView {
  constructor(tag) {
    super(`#${tag}`, optsFor('tag', tag, `hashtag:${tag}`));
  }
}
