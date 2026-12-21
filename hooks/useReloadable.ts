'use client';

import {useCallback, useEffect, useRef, useState} from 'react';

export interface UseReloadableResult<T> {
  /** The last answer. `null` until there is one, and after a failed load when the last answer was to another `scope`. */
  data: T | null;
  /** Any load, also a reload behind what is already shown. */
  isLoading: boolean;
  /** Loading, with nothing to show yet. */
  isInitialLoading: boolean;
  /** Resolves when the answer is shown, or when the load failed. */
  reload: () => Promise<void>;
  /** Changes what is shown without asking the server. */
  update: (change: (data: T) => T) => void;
}

/**
 * Data that is loaded again after a change, or when a filter changes. The last answer stays on screen until the next one
 * arrives, so nothing blinks and a list can show what changed (see `ListMotion`).
 *
 * `load` has to keep its identity between renders (`useCallback`): a new one starts a new load. It reports its own
 * errors. `scope` names what it asks for, so that an old answer never passes for the answer to a new question.
 */
export function useReloadable<T>(load: () => Promise<T>, scope: string): UseReloadableResult<T> {
  const [answer, setAnswer] = useState<{scope: string; data: T} | null>(null);
  /** The `load` whose first request is over: with any other one, that is still to come. */
  const [settledLoad, setSettledLoad] = useState<(() => Promise<T>) | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const newestRequest = useRef(0);

  const run = useCallback(() => {
    const request = ++newestRequest.current;
    return load()
      .then(
        (data) => () => ({scope, data}),
        () => (shown: {scope: string; data: T} | null) => (shown?.scope === scope ? shown : null)
      )
      .then((next) => {
        if (request !== newestRequest.current) return;
        setAnswer(next);
        setSettledLoad(() => load);
        setIsReloading(false);
      });
  }, [load, scope]);

  // `reload` is often called after an awaited request, from a render that is no longer the current one.
  const latestRun = useRef(run);
  useEffect(() => {
    latestRun.current = run;
    void run();
  }, [run]);
  const reload = useCallback(() => {
    setIsReloading(true);
    return latestRun.current();
  }, []);

  const update = useCallback((change: (data: T) => T) => {
    setAnswer((shown) => shown && {...shown, data: change(shown.data)});
  }, []);

  const isLoading = isReloading || settledLoad !== load;
  return {data: answer ? answer.data : null, isLoading, isInitialLoading: isLoading && answer === null, reload, update};
}
