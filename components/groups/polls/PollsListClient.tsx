'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {Plus, Search, Vote, X} from 'lucide-react';
import toast from 'react-hot-toast';

import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {Input} from '@/components/ui/Input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import PollCard from './PollCard';
import PollFormModal from './PollFormModal';
import {listPolls} from '@/lib/api/polls';
import {translatePollApiError, translatePollStatus} from '@/lib/i18n/polls';
import {normalizePollList} from '@/lib/polls/model';
import {matchesSearch} from '@/lib/utils/search';
import {stableKeys} from '@/lib/utils/stableKeys';
import {POLL_STATUSES, type PollStatus, type PollSummary} from '@/lib/polls/types';

export interface PollsListClientProps {
  groupId: string;
  permissions: {create: boolean};
}

const ALL = 'ALL';
const PAGE_SIZE = 50;
/** While searching, the remaining pages are loaded automatically — up to this many polls. */
const MAX_SEARCH_POLLS = 1000;

export default function PollsListClient({groupId, permissions}: PollsListClientProps) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const router = useRouter();
  const [polls, setPolls] = useState<PollSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState<PollStatus | typeof ALL>(ALL);
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  /** A failed page stops the auto-loading, otherwise it would retry forever. */
  const [loadFailed, setLoadFailed] = useState(false);
  const generation = useRef(0);

  const fetchPage = useCallback(
    async (offset: number) => {
      const {data} = await listPolls({
        group_id: groupId,
        status: statusFilter === ALL ? undefined : statusFilter,
        limit: PAGE_SIZE,
        offset
      });
      return normalizePollList(data);
    },
    [groupId, statusFilter]
  );

  useEffect(() => {
    let mounted = true;
    generation.current += 1;
    setLoading(true);
    setLoadFailed(false);
    fetchPage(0)
      .then((page) => {
        if (!mounted) return;
        setPolls(page);
        setHasMore(page.length === PAGE_SIZE);
        setHasLoaded(true);
      })
      .catch((error) => mounted && toast.error(translatePollApiError(t, error)))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [fetchPage, t]);

  const loadMore = useCallback(async () => {
    const current = generation.current;
    setLoadingMore(true);
    try {
      const page = await fetchPage(polls.length);
      if (current !== generation.current) return; // the filter changed meanwhile
      setPolls((existing) => [...existing, ...page]);
      setHasMore(page.length === PAGE_SIZE);
    } catch (error) {
      if (current !== generation.current) return;
      setLoadFailed(true);
      toast.error(translatePollApiError(t, error));
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, polls.length, t]);

  const query = search.trim();
  const searching = query.length > 0;
  const capped = polls.length >= MAX_SEARCH_POLLS;

  // The list is paged (50 per page, no total): a search over only the loaded page would silently miss
  // polls, so while a query is active the remaining pages are fetched one after another.
  useEffect(() => {
    if (searching && hasMore && !loading && !loadingMore && !loadFailed && !capped) void loadMore();
  }, [searching, hasMore, loading, loadingMore, loadFailed, capped, loadMore]);

  // Only the question is in the list answer — the option texts would need a backend search parameter.
  const visible = useMemo(() => polls.filter((poll) => matchesSearch([poll.question], query)), [polls, query]);
  const stillSearching = searching && hasMore && !capped && !loadFailed;
  // The ids are encrypted afresh in every response; the time of creation tells the polls apart.
  const keys = stableKeys(visible, (poll) => poll.createdAt || poll.question);

  const openPoll = (pollId: string) => {
    setCreateOpen(false);
    if (pollId) router.push(`/${locale}/groups/${encodeURIComponent(groupId)}/polls/${encodeURIComponent(pollId)}`);
  };

  return (
    <section className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">{t('list.title')}</h1>
        {permissions.create && (
          <Button variant="primary" startIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            {t('list.create')}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-[var(--text-secondary)]">{t('list.filter_status_label')}</span>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as PollStatus | typeof ALL)}>
          <SelectTrigger className="w-44" aria-label={t('list.filter_status_label')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('list.filter_status_all')}</SelectItem>
            {POLL_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {translatePollStatus(t, status)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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

      {loading && !hasLoaded ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className="space-y-2">
          {searching && polls.length > 0 && (
            <p className="text-xs text-[var(--text-tertiary)]" role="status">
              {stillSearching
                ? t('list.search_loading', {count: polls.length})
                : capped && hasMore
                  ? t('list.search_capped', {count: polls.length})
                  : loadFailed && hasMore
                    ? t('list.search_partial', {count: polls.length})
                    : t('list.search_count', {count: visible.length})}
            </p>
          )}
          <ListMotion
            ids={keys}
            scope={[statusFilter, query, polls.length].join('|')}
            aria-busy={loading}
            className="space-y-2"
            whenEmpty={
              polls.length === 0 ? (
                <EmptyState compact={false} icon={<Vote className="h-6 w-6" />}>
                  {statusFilter === ALL ? t('list.empty') : t('list.empty_filtered')}
                </EmptyState>
              ) : (
                !stillSearching && (
                  <EmptyState compact={false} icon={<Search className="h-6 w-6" />}>
                    {t('list.no_results', {query})}
                  </EmptyState>
                )
              )
            }
          >
            {visible.map((poll, index) => (
              <PollCard key={keys[index]} motionId={keys[index]} groupId={groupId} poll={poll} />
            ))}
          </ListMotion>
          {hasMore && !searching && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                {t('list.load_more')}
              </Button>
            </div>
          )}
        </div>
      )}

      <PollFormModal open={createOpen} groupId={groupId} onClose={() => setCreateOpen(false)} onSaved={openPoll} />
    </section>
  );
}
