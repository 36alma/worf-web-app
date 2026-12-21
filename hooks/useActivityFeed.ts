'use client';

import {useCallback} from 'react';
import {getDashboardActivity} from '@/lib/api/dashboard';
import type {ActivityItem} from '@/lib/types/dashboard';
import {activityTypes, type ActivityFilter} from '@/lib/utils/dashboardActivity';
import {useCursorList, type CursorPageParams} from './useCursorList';

export interface UseActivityFeedOptions {
  enabled?: boolean;
  filter: ActivityFilter;
  /** Only this group (its id as the group list or another row gave it); `null` for all. */
  groupId?: string | null;
  pageSize?: number;
  /** Reload whenever this changes. */
  refreshKey?: number;
}

export interface UseActivityFeedResult {
  /** Rows of the current filter; `null` until that filter has answered once (then the widget shows a skeleton). */
  items: ActivityItem[] | null;
  /** How many pages were asked for so far. */
  pages: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  failed: boolean;
  /** The last request was refused for going over the rate limit (429). */
  rateLimited: boolean;
  /** Fetches the next page with the cursor the last answer gave, and appends it. Rejects when the request fails. */
  loadMore: () => Promise<void>;
  retry: () => void;
}

export const isRateLimited = (error: unknown): boolean =>
  (error as {response?: {status?: number}} | null)?.response?.status === 429;

/**
 * The cross-group activity feed (`POST /v1/dashboard/activity`), newest first, paged by cursor.
 * Changing the filter or the group starts over — the old cursor belongs to the old filter and is dropped.
 */
export function useActivityFeed({
  enabled = true,
  filter,
  groupId = null,
  pageSize = 10,
  refreshKey = 0
}: UseActivityFeedOptions): UseActivityFeedResult {
  const fetchPage = useCallback(
    (page: CursorPageParams) => getDashboardActivity({...page, types: activityTypes(filter), group_id: groupId}),
    [filter, groupId]
  );
  const {items, pages, hasMore, loading, loadingMore, error, loadMore, reload} = useCursorList<ActivityItem>({
    enabled,
    fetchPage,
    scope: `${filter}|${groupId ?? ''}`,
    pageSize,
    refreshKey
  });

  return {
    items,
    pages,
    hasMore,
    loading,
    loadingMore,
    failed: error !== null,
    rateLimited: isRateLimited(error),
    loadMore,
    retry: reload
  };
}
