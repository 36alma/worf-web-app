'use client';

import {useCallback, useRef, useState} from 'react';

export interface UseBusyKeysResult {
  busyKeys: ReadonlySet<string>;
  /** Runs an action with the items marked as busy. Does nothing if all of them are busy already. */
  runBusy: (keys: readonly string[], action: () => Promise<void>) => Promise<void>;
}

/** Which list items an action is running on: until it ends they are dimmed and take no clicks (`data-busy`). */
export function useBusyKeys(): UseBusyKeysResult {
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set());
  // The state is only up to date after the next render, and a second click can come before that.
  const running = useRef(new Set<string>());

  const runBusy = useCallback(async (keys: readonly string[], action: () => Promise<void>) => {
    if (keys.length > 0 && keys.every((key) => running.current.has(key))) return;
    keys.forEach((key) => running.current.add(key));
    setBusyKeys(new Set(running.current));
    try {
      await action();
    } finally {
      keys.forEach((key) => running.current.delete(key));
      setBusyKeys(new Set(running.current));
    }
  }, []);

  return {busyKeys, runBusy};
}
