'use client';

import {useCallback} from 'react';
import {archiveInboxItems, actionInboxItem, deleteInboxItems, listInbox, markInboxRead} from '@/lib/api/notifications';
import type {
  InboxActionKind,
  InboxActionResponse,
  InboxFilter,
  InboxItem,
  NotificationCategory
} from '@/lib/types/notifications';
import {useCursorList, type CursorPageParams} from './useCursorList';

export interface UseInboxListOptions {
  enabled?: boolean;
  filter: InboxFilter;
  category?: NotificationCategory | null;
  pageSize?: number;
}

export interface UseInboxListResult {
  /** `null` until the current filter has answered once. */
  items: InboxItem[] | null;
  /** How many pages were asked for so far. */
  pages: number;
  hasMore: boolean;
  loadingMore: boolean;
  failed: boolean;
  loadMore: () => Promise<void>;
  reload: () => Promise<void>;
  /** Like the next two, resolves when the list shows the change. */
  markRead: (ids: string[], read: boolean) => Promise<void>;
  toggleArchive: (ids: string[], archived: boolean) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  /** Resolves to the server's response so the caller can navigate (`OPEN`) or toast on a hard failure. */
  performAction: (notificationId: string, action: InboxActionKind) => Promise<InboxActionResponse | null>;
}

const statusOf = (error: unknown) =>
  (error as {response?: {status?: number}} | undefined)?.response?.status ?? 0;

/**
 * The Inbox list (`POST /v1/notification/inbox/list`), newest first, paged by opaque cursor. Changing the filter or
 * category starts over. `markRead`/`toggleArchive`/`remove` reload what is shown afterwards — simpler and safer than
 * hand-rolled optimistic branching for a filter-dependent list. `performAction` is the one exception: the server's
 * answer is immediate and exact, so it patches the item in place.
 */
export function useInboxList({enabled = true, filter, category = null, pageSize = 20}: UseInboxListOptions): UseInboxListResult {
  const fetchPage = useCallback((page: CursorPageParams) => listInbox({filter, category, ...page}), [filter, category]);
  const {items, pages, hasMore, loadingMore, error, loadMore, reload, updateItems} = useCursorList<InboxItem>({
    enabled,
    fetchPage,
    scope: `${filter}|${category ?? ''}`,
    pageSize
  });

  const markRead = useCallback(async (ids: string[], read: boolean) => {
    if (ids.length === 0) return;
    await markInboxRead({notification_ids: ids, read});
    await reload();
  }, [reload]);

  const toggleArchive = useCallback(async (ids: string[], archived: boolean) => {
    if (ids.length === 0) return;
    await archiveInboxItems({notification_ids: ids, archived});
    await reload();
  }, [reload]);

  const remove = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    await deleteInboxItems({notification_ids: ids});
    await reload();
  }, [reload]);

  const patchItem = useCallback((notificationId: string, patch: Partial<InboxItem>) => {
    updateItems((current) => current.map((item) => (item.notification_id === notificationId ? {...item, ...patch} : item)));
  }, [updateItems]);

  const performAction = useCallback(
    async (notificationId: string, action: InboxActionKind): Promise<InboxActionResponse | null> => {
      try {
        const {data} = await actionInboxItem({notification_id: notificationId, action});
        if (action !== 'OPEN') {
          patchItem(notificationId, {
            read: true,
            action: {kind: 'EVENT_INVITATION', status: 'COMPLETED', available: [], result: data.result}
          });
        } else {
          patchItem(notificationId, {read: true});
        }
        return data;
      } catch (error) {
        const status = statusOf(error);
        if (status === 404) {
          updateItems((current) => current.filter((item) => item.notification_id !== notificationId));
        } else if (status === 403) {
          patchItem(notificationId, {action: {kind: 'EVENT_INVITATION', status: 'FORBIDDEN', available: [], result: null}});
        } else if (status === 409) {
          const payload = (error as {response?: {data?: Partial<InboxActionResponse>}}).response?.data;
          patchItem(notificationId, {
            action: {
              kind: 'EVENT_INVITATION',
              status: payload?.status === 'COMPLETED' ? 'COMPLETED' : 'EXPIRED',
              available: [],
              result: payload?.result ?? null
            }
          });
        }
        throw error;
      }
    },
    [patchItem, updateItems]
  );

  return {
    items,
    pages,
    hasMore,
    loadingMore,
    failed: error !== null,
    loadMore,
    reload,
    markRead,
    toggleArchive,
    remove,
    performAction
  };
}
