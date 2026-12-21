'use client';

import {useCallback, useEffect, useRef, useState} from 'react';

/** The most items the server gives in one answer. */
const MAX_LOAD_NUMBER = 50;

export interface CursorPageParams {
  /** The cursor the previous answer gave; left out for the first page. */
  before?: string;
  load_number: number;
}

export interface UseCursorListOptions<T> {
  enabled?: boolean;
  /** Has to keep its identity between renders (`useCallback`): a new one starts the list over. */
  fetchPage: (page: CursorPageParams) => Promise<{data: {items?: T[]; next_before?: string | null}}>;
  /** Names what `fetchPage` asks for, so that the items of one filter never pass for those of another. */
  scope: string;
  pageSize: number;
  /** Reloads whenever this changes. */
  refreshKey?: number;
}

export interface UseCursorListResult<T> {
  /** `null` until the current scope has answered once. */
  items: T[] | null;
  /** How many pages were asked for so far. */
  pages: number;
  hasMore: boolean;
  /** A (re)load from the top is running. */
  loading: boolean;
  loadingMore: boolean;
  /** Why the last load from the top failed; `null` while the next one is running. */
  error: unknown;
  /** Rejects when the request fails. */
  loadMore: () => Promise<void>;
  /** Loads everything shown again. Resolves when the answer is shown, or when the load failed. */
  reload: () => Promise<void>;
  updateItems: (update: (items: T[]) => T[]) => void;
}

interface Shown<T> {
  scope: string;
  pages: number;
  items: T[];
  next: string | null;
}

/** A list with the newest items first, paged by an opaque cursor. Only the newest load may change what is shown. */
export function useCursorList<T>({enabled = true, fetchPage, scope, pageSize, refreshKey = 0}: UseCursorListOptions<T>): UseCursorListResult<T> {
  const [shown, setShown] = useState<Shown<T> | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** The last load that is over; with any other `fetchPage` or `refreshKey` the next one is still to come. */
  const [settled, setSettled] = useState<{fetchPage: unknown; refreshKey: number} | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const newestRequest = useRef(0);
  const shownPages = useRef({scope, pages: 1});

  const load = useCallback(() => {
    const request = ++newestRequest.current;
    const pages = shownPages.current.scope === scope ? shownPages.current.pages : 1;

    const loadItems = async (): Promise<Shown<T> | null> => {
      const items: T[] = [];
      let next: string | null = null;
      let received = 0;
      do {
        const {data} = await fetchPage({
          ...(next ? {before: next} : {}),
          load_number: Math.min(pages * pageSize - items.length, MAX_LOAD_NUMBER)
        });
        if (request !== newestRequest.current) return null;
        const page = Array.isArray(data.items) ? data.items : [];
        received = page.length;
        items.push(...page);
        next = data.next_before ?? null;
      } while (next && received > 0 && items.length < pages * pageSize);
      return {scope, pages, items, next};
    };

    return loadItems()
      .then(
        (answer) => () => {
          setShown(answer);
          setError(null);
        },
        (reason: unknown) => () => setError(reason)
      )
      .then((show) => {
        if (request !== newestRequest.current) return;
        shownPages.current = {scope, pages};
        show();
        setSettled({fetchPage, refreshKey});
        setIsReloading(false);
        setLoadingMore(false);
      });
  }, [fetchPage, scope, pageSize, refreshKey]);

  // `reload` is often called after an awaited request, from a render that is no longer the current one.
  const latestLoad = useRef(load);
  useEffect(() => {
    latestLoad.current = load;
    if (!enabled) return;
    void load();
    return () => {
      newestRequest.current += 1;
      setSettled(null);
    };
  }, [enabled, load]);
  const reload = useCallback(() => {
    setIsReloading(true);
    return latestLoad.current();
  }, []);

  const loading = enabled && (isReloading || settled?.fetchPage !== fetchPage || settled.refreshKey !== refreshKey);
  const current = shown?.scope === scope ? shown : null;

  const loadMore = useCallback(async () => {
    if (!current?.next || loadingMore) return;
    const request = newestRequest.current;
    setLoadingMore(true);
    try {
      const {data} = await fetchPage({before: current.next, load_number: pageSize});
      if (request !== newestRequest.current) return;
      const pages = current.pages + 1;
      shownPages.current = {scope, pages};
      setShown((latest) => latest && {...latest, pages, items: [...latest.items, ...(data.items ?? [])], next: data.next_before ?? null});
    } finally {
      if (request === newestRequest.current) setLoadingMore(false);
    }
  }, [current, loadingMore, fetchPage, scope, pageSize]);

  const updateItems = useCallback((update: (items: T[]) => T[]) => {
    setShown((latest) => latest && {...latest, items: update(latest.items)});
  }, []);

  return {
    items: current?.items ?? null,
    pages: current?.pages ?? 1,
    hasMore: !!current?.next,
    loading,
    loadingMore,
    error: loading ? null : error,
    loadMore,
    reload,
    updateItems
  };
}
