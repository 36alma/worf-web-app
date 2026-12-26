'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import Link from 'next/link';
import {BellRing, FileUp, Plus, Search, Trash2, X} from 'lucide-react';
import toast from 'react-hot-toast';

import Button from '@/components/ui/Button';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {Input} from '@/components/ui/Input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import MinutesCard from './MinutesCard';
import {
  MINUTES_STATUSES,
  minutesKey,
  type MeetingMinutes,
  type MinutesListResponse,
  type MinutesStatus,
  type MinutesTagCount
} from './types';
import {listMinutes, listMinutesTags, listPendingWitnessMinutes} from '@/lib/api/minutes';
import {translateMinutesApiError, translateMinutesStatus} from '@/lib/i18n/minutes';
import {matchesSearch} from '@/lib/utils/search';
import {stableKeys} from '@/lib/utils/stableKeys';

export interface MinutesListClientProps {
  groupId: string;
  permissions: {create: boolean; approve: boolean; delete: boolean};
}

const ALL = 'ALL';
const PAGE_SIZE = 20;
/** While searching, the remaining pages are loaded automatically — up to this many pages. */
const MAX_SEARCH_PAGES = 25;

/** Which records the list shows: the default hides the archived ones (`archived_at`), `all` sends `archived: null`. */
type ArchivedView = 'active' | 'archived' | 'all';
const ARCHIVED_PARAM: Record<ArchivedView, boolean | null> = {active: false, archived: true, all: null};
const ARCHIVED_LABEL = {
  active: 'list.filter_archived_active',
  archived: 'list.filter_archived_only',
  all: 'list.filter_archived_all'
} as const;

export default function MinutesListClient({groupId, permissions}: MinutesListClientProps) {
  const t = useTranslations('group_minutes');
  const locale = useLocale();
  const [minutes, setMinutes] = useState<MeetingMinutes[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<MinutesStatus | typeof ALL>(ALL);
  const [archivedView, setArchivedView] = useState<ArchivedView>('active');
  const [tagFilter, setTagFilter] = useState<string>(ALL);
  /** The group's tags (with usage counts) — the options of the tag filter. */
  const [tags, setTags] = useState<MinutesTagCount[]>([]);
  /** `witness/pending`: the records awaiting *this* user's vote — the server does the matching. */
  const [pending, setPending] = useState<MeetingMinutes[]>([]);
  const [onlyPending, setOnlyPending] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  /** A failed page stops the auto-loading, otherwise it would retry forever. */
  const [loadFailed, setLoadFailed] = useState(false);
  const generation = useRef(0);

  const fetchPage = useCallback(
    async (pageNumber: number) => {
      const {data} = await listMinutes({
        group_id: groupId,
        page_number: pageNumber,
        load_number: PAGE_SIZE,
        status: statusFilter === ALL ? undefined : statusFilter,
        tag: tagFilter === ALL ? undefined : tagFilter,
        archived: ARCHIVED_PARAM[archivedView]
      });
      return data as MinutesListResponse;
    },
    [groupId, statusFilter, archivedView, tagFilter]
  );

  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const payload = await fetchPage(1);
      if (current !== generation.current) return; // the filters changed again meanwhile
      setMinutes(payload.minutes ?? []);
      setPage(1);
      setTotalPages(Math.max(1, payload.total_pages ?? 1));
      setHasLoaded(true);
    } catch (error) {
      if (current !== generation.current) return;
      toast.error(translateMinutesApiError(t, error, 'errors.default'));
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [fetchPage, t]);

  const loadMore = useCallback(async () => {
    const current = generation.current;
    setLoadingMore(true);
    try {
      const payload = await fetchPage(page + 1);
      if (current !== generation.current) return; // the filters changed meanwhile
      setMinutes((existing) => {
        const known = new Set(existing.map(minutesKey));
        return [...existing, ...(payload.minutes ?? []).filter((item) => !known.has(minutesKey(item)))];
      });
      setPage(page + 1);
      setTotalPages(Math.max(1, payload.total_pages ?? totalPages));
    } catch (error) {
      if (current !== generation.current) return;
      setLoadFailed(true);
      toast.error(translateMinutesApiError(t, error, 'errors.default'));
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, page, totalPages, t]);

  const query = search.trim();
  const searching = query.length > 0;
  const hasMore = page < totalPages;
  const capped = page >= MAX_SEARCH_PAGES;

  // The list is paged (20 per page): a search over only the loaded page would silently miss records, so
  // while a query is active the remaining pages are fetched one after another.
  useEffect(() => {
    if (searching && !onlyPending && hasMore && !loading && !loadingMore && !loadFailed && !capped) void loadMore();
  }, [searching, onlyPending, hasMore, loading, loadingMore, loadFailed, capped, loadMore]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let mounted = true;
    listMinutesTags({group_id: groupId})
      .then(({data}) => mounted && setTags((data as {tags?: MinutesTagCount[]}).tags ?? []))
      .catch(() => mounted && setTags([]));
    return () => {
      mounted = false;
    };
  }, [groupId]);

  useEffect(() => {
    if (!permissions.approve) {
      setPending([]);
      return;
    }
    let mounted = true;
    listPendingWitnessMinutes({group_id: groupId, page_number: 1, load_number: 50})
      .then(({data}) => mounted && setPending((data as MinutesListResponse).minutes ?? []))
      .catch(() => mounted && setPending([]));
    return () => {
      mounted = false;
    };
  }, [groupId, permissions.approve]);

  const pendingKeys = useMemo(() => new Set(pending.map(minutesKey)), [pending]);
  // The server orders tags by code point; the filter should follow the UI language.
  const sortedTags = useMemo(
    () => [...tags].sort((a, b) => a.name.localeCompare(b.name, locale, {sensitivity: 'base'})),
    [tags, locale]
  );
  // The list answer carries no agenda text — searching the content would need a backend search parameter.
  const visible = useMemo(
    () =>
      (onlyPending ? pending : minutes).filter((item) =>
        matchesSearch([item.subject, item.location, (item.tags ?? []).join(' ')], query)
      ),
    [onlyPending, pending, minutes, query]
  );
  const stillSearching = searching && !onlyPending && hasMore && !capped && !loadFailed;
  const filtered = statusFilter !== ALL || tagFilter !== ALL || archivedView !== 'active';
  const isEmpty = visible.length === 0 && !stillSearching;
  const keys = stableKeys(visible, minutesKey);

  return (
    <section className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">{t('list.title')}</h1>
        <div className="flex flex-wrap gap-2">
          {permissions.delete && (
            <Link href={`/${locale}/groups/${encodeURIComponent(groupId)}/minutes/trash`}>
              <Button variant="ghost" startIcon={<Trash2 className="h-4 w-4" />}>
                {t('list.trash')}
              </Button>
            </Link>
          )}
          {permissions.create && (
            <>
              <Link href={`/${locale}/groups/${encodeURIComponent(groupId)}/minutes/import`}>
                <Button variant="secondary" startIcon={<FileUp className="h-4 w-4" />}>
                  {t('list.import')}
                </Button>
              </Link>
              <Link href={`/${locale}/groups/${encodeURIComponent(groupId)}/minutes/new`}>
                <Button variant="primary" startIcon={<Plus className="h-4 w-4" />}>
                  {t('list.create')}
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-[var(--text-secondary)]">{t('list.filter_status_label')}</span>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as MinutesStatus | typeof ALL)}>
          <SelectTrigger className="w-52" aria-label={t('list.filter_status_label')} disabled={onlyPending}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('list.filter_status_all')}</SelectItem>
            {MINUTES_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {translateMinutesStatus(t, status)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="text-sm text-[var(--text-secondary)]">{t('list.filter_archived_label')}</span>
        <Select value={archivedView} onValueChange={(v) => setArchivedView(v as ArchivedView)}>
          <SelectTrigger className="w-40" aria-label={t('list.filter_archived_label')} disabled={onlyPending}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ARCHIVED_LABEL) as ArchivedView[]).map((view) => (
              <SelectItem key={view} value={view}>
                {t(ARCHIVED_LABEL[view])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {tags.length > 0 && (
          <>
            <span className="text-sm text-[var(--text-secondary)]">{t('list.filter_tag_label')}</span>
            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="w-48" aria-label={t('list.filter_tag_label')} disabled={onlyPending}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('list.filter_tag_all')}</SelectItem>
                {sortedTags.map((tag) => (
                  <SelectItem key={tag.name} value={tag.name}>
                    {tag.name} ({tag.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}

        {pending.length > 0 && (
          <Button
            variant={onlyPending ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={onlyPending}
            startIcon={<BellRing className="h-4 w-4" />}
            onClick={() => setOnlyPending((v) => !v)}
          >
            {t('list.filter_awaiting_me', {count: pending.length})}
          </Button>
        )}
        <div className="relative w-full sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('list.search_placeholder')}
            aria-label={t('list.search_placeholder')}
            className="pl-8 pr-8"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('list.search_clear')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {loading && !hasLoaded && !onlyPending ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className="space-y-2">
          {searching && !onlyPending && !isEmpty && (
            <p className="text-xs text-[var(--text-tertiary)]" role="status">
              {stillSearching
                ? t('list.search_loading', {count: minutes.length})
                : capped && hasMore
                  ? t('list.search_capped', {count: minutes.length})
                  : loadFailed && hasMore
                    ? t('list.search_partial', {count: minutes.length})
                    : t('list.search_count', {count: visible.length})}
            </p>
          )}
          <ListMotion
            ids={keys}
            scope={[onlyPending, statusFilter, archivedView, tagFilter, query, page].join('|')}
            aria-busy={loading && !onlyPending}
            className="space-y-2"
            whenEmpty={
              isEmpty && (
                <p className="motion-fade-in text-sm text-[var(--text-secondary)]" role="status">
                  {searching
                    ? t('list.no_results', {query})
                    : onlyPending
                      ? t('list.awaiting_empty')
                      : filtered
                        ? t('list.empty_filtered')
                        : t('list.empty')}
                </p>
              )
            }
          >
            {visible.map((item, index) => (
              <MinutesCard
                key={keys[index]}
                motionId={keys[index]}
                groupId={groupId}
                minutes={item}
                awaitingMyVote={pendingKeys.has(minutesKey(item))}
              />
            ))}
          </ListMotion>
          {!searching && !onlyPending && !isEmpty && hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                {t('list.load_more')}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
