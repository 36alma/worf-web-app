'use client';

import {useEffect, useState} from 'react';
import dynamic from 'next/dynamic';
import {Search} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useSearchStore} from '@/lib/store/searchStore';

/** Loaded with the first search, so that the header of every page does not pay for it. */
const SearchDialog = dynamic(() => import('./SearchDialog'), {ssr: false});

/** The search field of the header, which only opens the search window. Ctrl+K (⌘K) does the same from anywhere. */
export default function SearchLauncher() {
  const t = useTranslations('search');
  const {session, open} = useSearchStore();
  const [shortcut, setShortcut] = useState('Ctrl K');

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('⌘K');

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const {isOpen, close} = useSearchStore.getState();
      if (isOpen) close();
      else open();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={t('title')}
        onClick={open}
        className="inline-flex size-9 shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-accent/50 lg:w-60 lg:min-w-9 lg:shrink-[20] lg:justify-start lg:rounded-md lg:border lg:border-[var(--border-default)] lg:bg-[var(--bg-input)] lg:px-2.5"
      >
        <Search size={18} strokeWidth={1.75} className="shrink-0 lg:size-4" />
        <span className="hidden truncate text-[13px] text-[var(--text-tertiary)] lg:inline">{t('placeholder')}</span>
        <kbd className="ml-auto hidden shrink-0 rounded border border-[var(--border-default)] px-1.5 font-sans text-[11px] text-[var(--text-tertiary)] xl:inline">{shortcut}</kbd>
      </button>
      {session > 0 && <SearchDialog />}
    </>
  );
}
