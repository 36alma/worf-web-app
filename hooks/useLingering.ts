'use client';

import {useEffect, useState} from 'react';

/** Longer than the slowest closing animation in globals.css (`.sheet-panel`). */
export const DIALOG_EXIT_MS = 300;

/**
 * Keeps the last value for a moment after it is cleared, so a dialog that is mounted only while it has a subject can
 * play its closing animation:
 *
 *   const shown = useLingering(target);
 *   {shown && <Dialog open={target !== null} item={shown} />}
 *
 * Pass the state itself: a value rebuilt on every render would never settle.
 */
export function useLingering<T>(value: T | null | undefined | false, delay = DIALOG_EXIT_MS): T | null {
  const current = value === undefined || value === false ? null : value;
  const [kept, setKept] = useState<T | null>(current);
  if (current !== null && current !== kept) setKept(() => current);

  const closing = current === null && kept !== null;
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => setKept(null), delay);
    return () => clearTimeout(timer);
  }, [closing, delay]);

  return current ?? kept;
}
