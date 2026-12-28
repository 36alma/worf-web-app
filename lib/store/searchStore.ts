'use client';

import {create} from 'zustand';
import type {SimilarSource} from '@/lib/search/request';

interface SearchState {
  isOpen: boolean;
  /** Set while the window lists what is similar to an item, instead of what matches a text. */
  similarTo: SimilarSource | null;
  /** Changes with every opening, so that the window starts afresh even if it was open already. */
  session: number;
  open: () => void;
  openSimilar: (source: SimilarSource) => void;
  close: () => void;
}

/** The search window of the header, which any menu can open. */
export const useSearchStore = create<SearchState>()((set) => ({
  isOpen: false,
  similarTo: null,
  session: 0,
  open: () => set(({session}) => ({isOpen: true, similarTo: null, session: session + 1})),
  openSimilar: (source) => set(({session}) => ({isOpen: true, similarTo: source, session: session + 1})),
  close: () => set({isOpen: false})
}));
