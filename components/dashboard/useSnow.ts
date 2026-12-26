'use client';

import {useSyncExternalStore} from 'react';

/** `hidden` outside of the season, whatever was chosen before. */
export type SnowState = 'hidden' | 'off' | 'on';

const STORAGE_KEY = 'worf-dashboard-snow';
const DECEMBER = 11;
const JANUARY = 0;

const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

const readSnow = (): SnowState => {
  const month = new Date().getMonth();
  if (month !== DECEMBER && month !== JANUARY) return 'hidden';
  return localStorage.getItem(STORAGE_KEY) === 'on' ? 'on' : 'off';
};

/** The server knows neither the user's date nor the choice, and the first render in the browser has to match its HTML. */
const serverSnow = (): SnowState => 'hidden';

const chooseSnow = (on: boolean) => {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  // The browser sends this event to the other tabs only.
  window.dispatchEvent(new StorageEvent('storage', {key: STORAGE_KEY}));
};

/** Whether it snows on the dashboard: only in December and January, and only once switched on. The browser remembers it. */
export const useSnow = (): [SnowState, (on: boolean) => void] => [
  useSyncExternalStore(subscribe, readSnow, serverSnow),
  chooseSnow
];
