import type {InboxItem} from '@/lib/types/notifications';

/** Tells a notification apart from the others in every response; its `notification_id` is encrypted afresh each time. */
export const inboxItemKey = (item: Pick<InboxItem, 'created_at' | 'notification_type' | 'title'>): string =>
  `${item.created_at}|${item.notification_type}|${item.title}`;
