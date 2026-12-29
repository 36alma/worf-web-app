'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {findSimilar, searchAll, SEARCH_LIMITS, type SearchResponse, type SearchResult} from '@/lib/api/search';
import type {SearchRequest} from '@/lib/search/request';

export const SEARCH_DELAY_MS = 280;
const PAGE_SIZE = 20;

interface Shown extends Pick<SearchResponse, 'total' | 'counts' | 'fuzzy'> {
  requestKey: string;
  results: SearchResult[];
  /** Where the next page starts; `null` when there is none. */
  nextOffset: number | null;
}

export interface UseSearchResult {
  /** The newest answer, `null` before the first one. While `loading`, it is still the one to the previous request. */
  answer: Pick<Shown, 'results' | 'total' | 'counts' | 'fuzzy'> | null;
  loading: boolean;
  /** Why the current request failed, otherwise `null`. */
  error: unknown;
  hasMore: boolean;
  loadingMore: boolean;
  /** Rejects when the request fails. */
  loadMore: () => Promise<void>;
  retry: () => void;
}

async function send(request: SearchRequest, offset: number, signal: AbortSignal): Promise<Omit<Shown, 'requestKey'>> {
  const {data} =
    request.kind === 'query'
      ? await searchAll({...request.payload, limit: PAGE_SIZE, offset}, signal)
      : await findSimilar({...request.payload, limit: PAGE_SIZE}, signal);

  const results = data.results ?? [];
  const next = offset + results.length;
  // Similar items come in one page.
  const hasNext = request.kind === 'query' && results.length > 0 && next < data.total && next <= SEARCH_LIMITS.offset;
  return {results, total: data.total, counts: data.counts ?? {}, fuzzy: data.fuzzy, nextOffset: hasNext ? next : null};
}

/** Sends `request` once it has stayed the same for a moment. A newer one takes the place of the one still running. */
export function useSearch(request: SearchRequest | null): UseSearchResult {
  const requestKey = request ? JSON.stringify(request) : '';
  const [shown, setShown] = useState<Shown | null>(null);
  const [failure, setFailure] = useState<{requestKey: string; error: unknown} | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const running = useRef(new AbortController());

  useEffect(() => {
    setFailure(null);
    if (!requestKey) {
      setShown(null);
      return;
    }

    const controller = new AbortController();
    running.current = controller;
    const {signal} = controller;
    const current = JSON.parse(requestKey) as SearchRequest;
    const timer = setTimeout(
      () => {
        send(current, 0, signal).then(
          (page) => !signal.aborted && setShown({requestKey, ...page}),
          (error: unknown) => !signal.aborted && setFailure({requestKey, error})
        );
      },
      current.kind === 'query' ? SEARCH_DELAY_MS : 0
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [requestKey, attempt]);

  const nextOffset = shown?.requestKey === requestKey ? shown.nextOffset : null;
  const loadMore = useCallback(async () => {
    if (nextOffset === null || loadingMore) return;
    const {signal} = running.current;
    setLoadingMore(true);
    try {
      const page = await send(JSON.parse(requestKey) as SearchRequest, nextOffset, signal);
      if (signal.aborted) return;
      setShown((latest) => {
        if (!latest) return latest;
        // The list may have moved between the two answers.
        const known = new Set(latest.results.map(({key}) => key));
        return {...latest, results: [...latest.results, ...page.results.filter(({key}) => !known.has(key))], nextOffset: page.nextOffset};
      });
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      setLoadingMore(false);
    }
  }, [requestKey, nextOffset, loadingMore]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  const error = failure?.requestKey === requestKey ? failure.error : null;
  return {
    answer: requestKey ? shown : null,
    loading: requestKey !== '' && !error && shown?.requestKey !== requestKey,
    error,
    hasMore: nextOffset !== null,
    loadingMore,
    loadMore,
    retry
  };
}
