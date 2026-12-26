'use client';

import {useCallback, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import toast from 'react-hot-toast';
import {Check, ChevronDown, ClipboardCheck, X} from 'lucide-react';
import Button from '@/components/ui/Button';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import MarkdownRenderer from '@/components/posts/MarkdownRenderer';
import RejectReviewModal from '@/components/posts/RejectReviewModal';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useReloadable} from '@/hooks/useReloadable';
import {approvePostReview, getPendingPostReviews, rejectPostReview} from '@/lib/api/posts';
import {findArray, httpStatus, numberField} from '@/lib/posts/model';
import {stableKeys} from '@/lib/utils/stableKeys';
import {formatDateTime} from '@/components/posts/PostReadScreen';

interface PendingItem {
  /** Stays the same in every response, unlike `id`. */
  key: string;
  id: string;
  title: string;
  content: string;
  author: string;
  submittedAt: string;
}

interface PostReviewQueueProps {
  groupId?: string;
  onChanged: () => void;
}

export default function PostReviewQueue({groupId, onChanged}: PostReviewQueueProps) {
  const t = useTranslations('posts.review');
  const postsT = useTranslations('posts');
  const locale = useLocale();
  const [expanded, setExpanded] = useState('');
  const {busyKeys, runBusy} = useBusyKeys();
  const [rejecting, setRejecting] = useState<PendingItem | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await getPendingPostReviews(groupId, 1, 50);
      const rows = findArray(response.data, ['pending']).map((item) => {
        const row = (item ?? {}) as Record<string, unknown>;
        const author = (row.author && typeof row.author === 'object' ? row.author : {}) as Record<string, unknown>;
        return {
          id: String(row.post_id ?? ''),
          title: String(row.title ?? ''),
          content: String(row.content ?? ''),
          author: String(author.name ?? (typeof row.author === 'string' ? row.author : '')),
          submittedAt: String(row.submitted_at ?? '')
        };
      });
      const keys = stableKeys(rows, (row) => row.submittedAt);
      return {
        items: rows.map((row, index): PendingItem => ({...row, key: keys[index]})),
        total: numberField(response.data, ['total_pending'], rows.length)
      };
    } catch (error) {
      toast.error(t('loadError'));
      throw error;
    }
  }, [groupId, t]);
  const {data, isInitialLoading, reload} = useReloadable(load, groupId ?? '');
  const {items, total} = data ?? {items: [], total: 0};

  const decide = (item: PendingItem, decision: 'approve' | 'reject', comment = '') =>
    runBusy([item.key], async () => {
      try {
        if (decision === 'approve') {
          await approvePostReview(groupId, item.id);
          toast.success(t('approved'));
        } else {
          await rejectPostReview(groupId, item.id, comment);
          toast.success(t('rejected'));
        }
        setRejecting(null);
        onChanged();
        await reload();
      } catch (error) {
        toast.error(httpStatus(error) === 403 ? t('ownPostForbidden') : t('decisionError'));
      }
    });

  if (isInitialLoading) {
    return (
      <div className="space-y-2" role="status" aria-label={postsT('loading')}>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--text-tertiary)]">{t('queueNote', {count: total})}</p>
      <ListMotion
        as="ul"
        ids={items.map((item) => item.key)}
        scope={groupId}
        className="space-y-2"
        whenEmpty={
          <div className="motion-fade-in empty-state surface">
            <div className="empty-state-icon">
              <ClipboardCheck size={40} />
            </div>
            <h3 className="empty-state-title">{t('queueEmpty')}</h3>
          </div>
        }
      >
        {items.map((item) => {
          const open = expanded === item.key;
          const isBusy = busyKeys.has(item.key);
          return (
            <li key={item.key} data-motion-id={item.key} data-busy={isBusy || undefined} className="surface rounded-xl p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setExpanded(open ? '' : item.key)}>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                    <ChevronDown size={14} className={`shrink-0 transition-transform ${open ? '' : '-rotate-90'}`} />
                    <span className="truncate">{item.title || postsT('untitled')}</span>
                  </span>
                  <span className="mt-0.5 block pl-5 text-xs text-[var(--text-tertiary)]">
                    {[item.author || postsT('unknownAuthor'), t('submittedAt', {value: formatDateTime(item.submittedAt, locale, '—')})].join(' · ')}
                  </span>
                </button>
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" startIcon={<Check size={14} />} disabled={isBusy} onClick={() => void decide(item, 'approve')}>
                    {t('approve')}
                  </Button>
                  <Button size="sm" variant="danger" startIcon={<X size={14} />} disabled={isBusy} onClick={() => setRejecting(item)}>
                    {t('reject')}
                  </Button>
                </div>
              </div>
              {open && (
                <MarkdownRenderer content={item.content} className="motion-rise-in mt-3 border-t border-[var(--border-subtle)] pt-3" />
              )}
            </li>
          );
        })}
      </ListMotion>

      <RejectReviewModal
        open={Boolean(rejecting)}
        postTitle={rejecting?.title || postsT('untitled')}
        busy={Boolean(rejecting && busyKeys.has(rejecting.key))}
        onCancel={() => setRejecting(null)}
        onConfirm={(comment) => rejecting && void decide(rejecting, 'reject', comment)}
      />
    </div>
  );
}
