import type {ActivityItem} from '@/lib/types/dashboard';

/** The entity filter of the feed: everything, or one entity's events (`task`, `minutes` — the API's entity tokens). */
export type ActivityFilter = 'all' | 'task' | 'minutes';

export const ACTIVITY_FILTERS: ActivityFilter[] = ['all', 'task', 'minutes'];

/** The `types` request field for a filter; `null` asks for everything. */
export const activityTypes = (filter: ActivityFilter): string[] | null => (filter === 'all' ? null : [filter]);

/** Tells an event apart from the others in every response; `entity.id` is encrypted afresh each time. */
export const activityKey = (item: Pick<ActivityItem, 'occurred_at' | 'type' | 'entity'>): string =>
  `${item.occurred_at}|${item.type}|${item.entity.title}`;
