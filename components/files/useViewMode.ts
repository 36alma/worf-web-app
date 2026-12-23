'use client';

import { useSyncExternalStore } from 'react';

export type ViewMode = 'list' | 'grid';

const STORAGE_KEY = 'worf-files-view';

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

const readView = (): ViewMode => (localStorage.getItem(STORAGE_KEY) === 'grid' ? 'grid' : 'list');

/** The server does not know the choice, and the first render in the browser has to match its HTML. */
const serverView = (): ViewMode => 'list';

const chooseView = (view: ViewMode) => {
  localStorage.setItem(STORAGE_KEY, view);
  // The browser sends this event to the other tabs only.
  window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
};

/** Whether the files are shown as a list or as a grid. The browser remembers the choice. */
export const useViewMode = (): [ViewMode, (view: ViewMode) => void] => [
  useSyncExternalStore(subscribe, readView, serverView),
  chooseView
];
