// Notifications view: v1 list + user:notification stream + unread badge.

import { TimelineView } from './timeline.js';
import { ipc } from '../core/ipc.js';
import { store } from '../core/store.js';
import { renderNotification } from '../widgets/notification.js';

export class NotificationsView extends TimelineView {
  constructor() {
    super('Notifications', {
      chrome: false,
      fetcher: (url) => ipc.notificationsFetch(url),
      makeItem: (n) => renderNotification(n),
      streamTopic: 'user:notification',
    });
  }

  onCustomStreamEvent(evt, entity) {
    if (evt.event !== 'notification') return;
    this.insertItems([entity], 'top');
    // mark read: newest id wins
    const newest = this.items[0]?.id;
    if (newest) ipc.notificationsMarkRead(newest).catch(() => {});
    store.setUnread(0);
  }

  onShow() {
    super.onShow();
    // entering the view clears the badge
    setTimeout(() => {
      const newest = this.items[0]?.id;
      if (newest) ipc.notificationsMarkRead(newest).catch(() => {});
      store.setUnread(0);
    }, 1500);
  }
}
