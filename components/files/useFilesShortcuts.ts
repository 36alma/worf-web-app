'use client';

import { useEffect, useRef } from 'react';
import { classifyTarget, resolveShortcut, type ShortcutAction } from './selection';

interface UseFilesShortcutsOptions {
  entryCount: number;
  selectedCount: number;
  onAction: (action: ShortcutAction) => void;
}

/**
 * Window-level keyboard shortcuts of the files view. The decision lives in `resolveShortcut`;
 * this only feeds it the current state and applies the result.
 */
export function useFilesShortcuts({ entryCount, selectedCount, onAction }: UseFilesShortcutsOptions) {
  const latest = useRef({ entryCount, selectedCount, onAction });
  useEffect(() => {
    latest.current = { entryCount, selectedCount, onAction };
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const { entryCount: count, selectedCount: selected, onAction: run } = latest.current;
      const action = resolveShortcut(event, {
        target: classifyTarget(event.target),
        overlayOpen: Boolean(document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')),
        entryCount: count,
        selectedCount: selected,
      });
      if (!action) return;
      event.preventDefault();
      run(action);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
