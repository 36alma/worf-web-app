'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface DualListPage<A, B> {
  listA: A[];
  listB: B[];
  totalA: number;
  totalB: number;
}

export interface UsePagedDualListResult<A, B> extends DualListPage<A, B> {
  /** How many of each list have been asked for so far. */
  loadedCount: number;
  /** Any load, also a reload behind a list that is already shown. */
  isLoading: boolean;
  /** Loading, with nothing to show yet: not even that there are no items. */
  isInitialLoading: boolean;
  /** `loadMore` was called and its items are not here yet. */
  isLoadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  /** Reloads everything on screen. Resolves when the answer is shown, or when it failed and the old lists stay. */
  reset: () => Promise<void>;
}

interface Load {
  from: number;
  to: number;
  isMore: boolean;
}

/**
 * Shared pagination for the backend endpoints that return two lists (subfolders+files, or folders+files) sharing one
 * offset/limit pair (spec: folders/list §5.1, starred/list §9, and the combined trash view). `loadMore` appends;
 * `reset` (used after a mutation) reloads and replaces. `fetchPage` reports its own errors; the lists then stay as is.
 */
export function usePagedDualList<A, B>(
  fetchPage: (offset: number, limit: number) => Promise<DualListPage<A, B>>,
  limit: number,
  deps: unknown[]
): UsePagedDualListResult<A, B> {
  const [data, setData] = useState({ listA: [] as A[], listB: [] as B[], totalA: 0, totalB: 0, loadedCount: limit });
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pending, setPending] = useState<Load | null>({ from: 0, to: limit, isMore: false });

  // The newest load still under way. Two can run at once (opening folders quickly, or two changes in a row), and the
  // older one may answer last. Only the newest may change the lists, otherwise they would go back to an earlier state.
  const newest = useRef<Load | null>(null);

  const load = useCallback(
    async (request: Load) => {
      const { from, to } = request;
      newest.current = request;
      setPending(request);
      try {
        const offsets = Array.from({ length: Math.ceil((to - from) / limit) }, (_, index) => from + index * limit);
        const pages = await Promise.all(offsets.map((offset) => fetchPage(offset, limit)));
        if (request !== newest.current) return;
        const { totalA, totalB } = pages[pages.length - 1];
        setData((shown) => ({
          listA: [...(from === 0 ? [] : shown.listA), ...pages.flatMap((page) => page.listA)],
          listB: [...(from === 0 ? [] : shown.listB), ...pages.flatMap((page) => page.listB)],
          totalA,
          totalB,
          loadedCount: to,
        }));
        setHasLoaded(true);
      } catch {
        // `fetchPage` has already told the user.
      } finally {
        if (request === newest.current) {
          newest.current = null;
          setPending(null);
        }
      }
    },
    [fetchPage, limit]
  );

  // `reset` is often called after an awaited request, from a render that is no longer the current one.
  const latest = useRef({ load, loadedCount: data.loadedCount });
  useEffect(() => {
    latest.current = { load, loadedCount: data.loadedCount };
  });

  useEffect(() => {
    void load({ from: 0, to: limit, isMore: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reset = useCallback(() => {
    const overtaken = newest.current;
    const to = overtaken?.to ?? latest.current.loadedCount;
    return latest.current.load({ from: 0, to, isMore: overtaken?.isMore ?? false });
  }, []);

  const loadMore = useCallback(() => {
    const overtaken = newest.current;
    if (overtaken?.isMore) return;
    // A reload under way would be overtaken and its answer dropped, so this one starts from the top in its place.
    const from = overtaken ? 0 : latest.current.loadedCount;
    void latest.current.load({ from, to: (overtaken?.to ?? from) + limit, isMore: true });
  }, [limit]);

  return {
    ...data,
    isLoading: pending !== null,
    isInitialLoading: pending !== null && !hasLoaded,
    isLoadingMore: pending?.isMore ?? false,
    hasMore: data.loadedCount < data.totalA || data.loadedCount < data.totalB,
    loadMore,
    reset,
  };
}
