'use client';

import {useEffect, useRef, useState, type KeyboardEvent, type RefObject} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {Command} from 'cmdk';
import {Loader2, ScanSearch, Search, SlidersHorizontal, X} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import {useLingering} from '@/hooks/useLingering';
import {useSearch} from '@/hooks/useSearch';
import {SEARCH_LIMITS, SEARCH_TYPES, type SearchResult, type SearchType} from '@/lib/api/search';
import {translateSearchApiError} from '@/lib/i18n/search';
import {buildQueryRequest, buildSimilarRequest, countFilters, NO_FILTERS, type SimilarSource} from '@/lib/search/request';
import {resultHref} from '@/lib/search/resultHref';
import {readTypeSign, TYPE_SIGNS} from '@/lib/search/typeSigns';
import {useSearchStore} from '@/lib/store/searchStore';
import {cn} from '@/lib/utils/cn';
import {focusWindow} from '@/lib/utils/focusWindow';
import FilterChip from './FilterChip';
import OpenedResult, {type WindowedResult} from './OpenedResult';
import SearchFilterPanel from './SearchFilterPanel';
import SearchResultRow from './SearchResultRow';
import {TYPE_META} from './typeMeta';

const LOAD_MORE = '__load_more__';
const itemClass = 'flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-[var(--bg-active)]';

/** `Command` moves in the list and opens the selected result by keys, which the controls above the list need themselves. */
const keepKeys = (event: KeyboardEvent) => event.stopPropagation();

/** Without a mouse, focusing the field brings up a keyboard that covers the results. */
const hasMouse = () => window.matchMedia('(any-pointer: fine)').matches;

/** The search across every group, and the list of items similar to one. */
export default function SearchDialog() {
  const t = useTranslations('search');
  const {isOpen, similarTo, session, close} = useSearchStore();
  const [opened, setOpened] = useState<WindowedResult | null>(null);
  const shownResult = useLingering(opened);
  const fieldRef = useRef<HTMLInputElement>(null);

  // The window of a result gives the focus back to nobody when it closes, and the list is moved in from the field.
  useEffect(() => {
    if (!shownResult) return;
    return () => {
      if (hasMouse()) fieldRef.current?.focus();
    };
  }, [shownResult]);

  const handleOpenAutoFocus = (event: Event) => {
    if (similarTo && !hasMouse()) {
      focusWindow(event);
      return;
    }
    event.preventDefault();
    fieldRef.current?.focus();
  };

  return (
    <>
      <Dialog.Root open={isOpen} onOpenChange={(open) => !open && close()}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby={undefined}
            onOpenAutoFocus={handleOpenAutoFocus}
            className="dialog-content fixed inset-x-0 top-[max(16px,env(safe-area-inset-top))] z-50 mx-auto flex max-h-[80dvh] w-[min(92vw,720px)] flex-col overflow-hidden rounded-[var(--radius-lg)] border-[0.5px] border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl focus:outline-none md:top-[10vh]"
          >
            <Dialog.Title className="sr-only">{t('title')}</Dialog.Title>
            <SearchWindow key={session} fieldRef={fieldRef} onOpen={setOpened} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {shownResult && <OpenedResult key={shownResult.key} result={shownResult} open={opened !== null} onClose={() => setOpened(null)} />}
    </>
  );
}

interface SearchWindowProps {
  fieldRef: RefObject<HTMLInputElement>;
  onOpen: (result: WindowedResult) => void;
}

function SearchWindow({fieldRef, onOpen}: SearchWindowProps) {
  const t = useTranslations('search');
  const navT = useTranslations('nav');
  const locale = useLocale();
  const router = useRouter();
  const close = useSearchStore((state) => state.close);

  const [similarTo, setSimilarTo] = useState<SimilarSource | null>(() => useSearchStore.getState().similarTo);
  const [text, setText] = useState('');
  const [type, setType] = useState<SearchType | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);

  const request = similarTo ? buildSimilarRequest(similarTo, type) : buildQueryRequest(text, type, filters);
  const {answer, loading, error, hasMore, loadingMore, loadMore, retry} = useSearch(request);
  const activeFilters = countFilters(filters);

  const handleText = (value: string) => {
    const sign = readTypeSign(value);
    if (sign) setType(sign.type);
    setText(sign ? sign.rest : value);
    setSimilarTo(null);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // The list still answers the previous text: Enter would open something that is not looked for any more.
    if (event.key === 'Enter' && loading) event.preventDefault();
    if (event.key !== 'Backspace' || text) return;
    if (type) setType(null);
    else setSimilarTo(null);
  };

  const handleOpen = (result: SearchResult) => {
    if (result.type === 'task' || result.type === 'file') {
      onOpen(result);
      return;
    }
    const href = resultHref(result, locale);
    if (!href) {
      toast.error(t('errors.default'));
      return;
    }
    close();
    router.push(href);
  };

  const handleLoadMore = async () => {
    try {
      await loadMore();
    } catch (reason) {
      toast.error(translateSearchApiError(t, reason));
    }
  };

  const chip = (value: SearchType | null, label: string) => {
    const count = value ? answer?.counts[value] : answer?.total;
    // Of the types that were not asked for, nothing is known.
    const isCounted = !loading && count !== undefined && (type === null || type === value);
    return (
      <FilterChip key={label} isOn={type === value} onClick={() => setType(value)} title={value ? t('sign_hint', {sign: TYPE_SIGNS[value]}) : undefined}>
        {label}
        {isCounted && <span className="text-xs tabular-nums opacity-70">{count}</span>}
      </FilterChip>
    );
  };

  return (
    <Command shouldFilter={false} loop label={t('title')} onKeyDown={handleKeyDown} className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-4">
        {loading ? (
          <Loader2 size={18} strokeWidth={1.75} className="shrink-0 animate-spin text-fg-muted" aria-hidden />
        ) : (
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-fg-muted" aria-hidden />
        )}
        {similarTo && (
          <span className="flex min-w-0 max-w-[60%] items-center gap-1.5 rounded-full bg-accent-muted py-1 pl-2.5 pr-1 text-[13px] text-[color:var(--badge-accent-text)]">
            <ScanSearch size={14} strokeWidth={1.75} className="shrink-0" aria-hidden />
            <span className="truncate" title={similarTo.title}>
              {t('similar_to', {title: similarTo.title})}
            </span>
            <button type="button" onKeyDown={keepKeys} onClick={() => setSimilarTo(null)} aria-label={t('leave_similar')} className="shrink-0 rounded-full p-1 hover:bg-white/10">
              <X size={12} strokeWidth={2} />
            </button>
          </span>
        )}
        {/* 16px on phones: below that iOS zooms in on the field. */}
        <Command.Input
          ref={fieldRef}
          value={text}
          onValueChange={handleText}
          maxLength={SEARCH_LIMITS.query}
          placeholder={similarTo ? t('new_search') : t('placeholder')}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-fg !outline-none placeholder:text-fg-muted md:text-[15px]"
        />
        <Dialog.Close asChild>
          <button type="button" onKeyDown={keepKeys} aria-label={t('close')} className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-[var(--bg-hover)] hover:text-fg">
            <X size={16} strokeWidth={2} />
          </button>
        </Dialog.Close>
      </div>

      <div onKeyDown={keepKeys} className="shrink-0 space-y-3 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t('types_label')} className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
            {chip(null, t('all_types'))}
            {SEARCH_TYPES.map((value) => chip(value, navT(TYPE_META[value].navKey)))}
          </div>
          {!similarTo && (
            <button
              type="button"
              aria-expanded={areFiltersOpen}
              aria-label={t('filters.title')}
              title={t('filters.title')}
              onClick={() => setAreFiltersOpen((isShown) => !isShown)}
              className={cn(
                'inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-fg',
                activeFilters > 0 ? 'text-accent' : 'text-fg-muted'
              )}
            >
              <SlidersHorizontal size={16} strokeWidth={1.75} />
              {activeFilters > 0 && <span className="ml-0.5 text-xs tabular-nums">{activeFilters}</span>}
            </button>
          )}
        </div>
        {areFiltersOpen && !similarTo && <SearchFilterPanel filters={filters} onChange={setFilters} />}
      </div>

      <Command.List className="min-h-[120px] flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        {error ? (
          <EmptyState
            className="m-2"
            action={
              <Button type="button" size="sm" onKeyDown={keepKeys} onClick={retry}>
                {t('retry')}
              </Button>
            }
          >
            {translateSearchApiError(t, error)}
          </EmptyState>
        ) : !request ? (
          <div className="space-y-2 px-3 py-4 text-sm text-fg-muted">
            <p>{t('hint')}</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {SEARCH_TYPES.map((value) => (
                <span key={value} className="inline-flex items-center gap-1.5">
                  <kbd className="inline-flex size-5 items-center justify-center rounded border border-border bg-surface-1 font-mono text-fg-secondary">{TYPE_SIGNS[value]}</kbd>
                  {navT(TYPE_META[value].navKey)}
                </span>
              ))}
            </p>
          </div>
        ) : !answer ? (
          <div className="space-y-2 p-1" aria-hidden>
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton-shimmer h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : answer.results.length === 0 && !loading ? (
          <EmptyState className="m-2" icon={<Search size={20} strokeWidth={1.75} />}>
            {similarTo ? t('no_similar') : t('no_results', {query: text.trim()})}
          </EmptyState>
        ) : (
          <div className={cn('transition-opacity', loading && 'opacity-50')}>
            {answer.fuzzy && <p className="px-3 pb-1 pt-1.5 text-xs text-fg-muted">{t('fuzzy')}</p>}
            {answer.results.map((result) => (
              <Command.Item key={result.key} value={result.key} onSelect={() => handleOpen(result)} className={itemClass}>
                <SearchResultRow result={result} />
              </Command.Item>
            ))}
            {hasMore && (
              <Command.Item value={LOAD_MORE} disabled={loadingMore} onSelect={() => void handleLoadMore()} className={cn(itemClass, 'justify-center text-[13px] text-fg-secondary data-[disabled=true]:opacity-50')}>
                {loadingMore ? t('loading_more') : t('load_more')}
              </Command.Item>
            )}
          </div>
        )}
      </Command.List>
    </Command>
  );
}
