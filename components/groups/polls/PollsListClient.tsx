'use client';

import {useCallback, useEffect, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {Plus, Vote} from 'lucide-react';
import toast from 'react-hot-toast';

import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import PollCard from './PollCard';
import PollFormModal from './PollFormModal';
import {listPolls} from '@/lib/api/polls';
import {translatePollApiError, translatePollStatus} from '@/lib/i18n/polls';
import {normalizePollList} from '@/lib/polls/model';
import {POLL_STATUSES, type PollStatus, type PollSummary} from '@/lib/polls/types';

export interface PollsListClientProps {
  groupId: string;
  permissions: {create: boolean};
}

const ALL = 'ALL';
const PAGE_SIZE = 50;

export default function PollsListClient({groupId, permissions}: PollsListClientProps) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const router = useRouter();
  const [polls, setPolls] = useState<PollSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState<PollStatus | typeof ALL>(ALL);
  const [createOpen, setCreateOpen] = useState(false);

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
    setLoading(true);
    fetchPage(0)
      .then((page) => {
        if (!mounted) return;
        setPolls(page);
        setHasMore(page.length === PAGE_SIZE);
      })
      .catch((error) => mounted && toast.error(translatePollApiError(t, error)))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [fetchPage, t]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await fetchPage(polls.length);
      setPolls((current) => [...current, ...page]);
      setHasMore(page.length === PAGE_SIZE);
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    } finally {
      setLoadingMore(false);
    }
  };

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
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : polls.length === 0 ? (
        <EmptyState compact={false} icon={<Vote className="h-6 w-6" />}>
          {statusFilter === ALL ? t('list.empty') : t('list.empty_filtered')}
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {polls.map((poll) => (
            <PollCard key={poll.id} groupId={groupId} poll={poll} />
          ))}
          {hasMore && (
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
