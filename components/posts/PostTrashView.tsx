'use client';

import {useCallback, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import toast from 'react-hot-toast';
import {RotateCcw, Trash2} from 'lucide-react';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useReloadable} from '@/hooks/useReloadable';
import {getPostTrash, purgePosts, restorePosts} from '@/lib/api/posts';
import {findArray} from '@/lib/posts/model';
import {stableKeys} from '@/lib/utils/stableKeys';
import {formatDateTime} from '@/components/posts/PostReadScreen';

interface TrashItem {
  /** Stays the same in every response, unlike `id`. */
  key: string;
  id: string;
  title: string;
  deletedAt: string;
  purgeAfter: string;
}

interface PostTrashViewProps {
  groupId?: string;
  canRestore: boolean;
  canPurge: boolean;
  onRestored: () => void;
}

const daysLeft = (iso: string): number | null => {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return null;
  return Math.max(0, Math.ceil((at - Date.now()) / 86_400_000));
};

export default function PostTrashView({groupId, canRestore, canPurge, onRestored}: PostTrashViewProps) {
  const t = useTranslations('posts.trash');
  const postsT = useTranslations('posts');
  const locale = useLocale();
  const {busyKeys, runBusy} = useBusyKeys();
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null);

  const load = useCallback(async (): Promise<TrashItem[]> => {
    try {
      const response = await getPostTrash(groupId, 1, 100);
      const rows = findArray(response.data, ['posts']).map((item) => {
        const row = (item ?? {}) as Record<string, unknown>;
        return {
          id: String(row.post_id ?? ''),
          title: String(row.title ?? ''),
          deletedAt: String(row.deleted_at ?? ''),
          purgeAfter: String(row.purge_after ?? '')
        };
      });
      const keys = stableKeys(rows, (row) => `${row.deletedAt}|${row.title}`);
      return rows.map((row, index) => ({...row, key: keys[index]}));
    } catch (error) {
      toast.error(t('loadError'));
      throw error;
    }
  }, [groupId, t]);
  const {data, isInitialLoading, reload} = useReloadable(load, groupId ?? '');
  const items = data ?? [];

  const restore = (item: TrashItem) =>
    runBusy([item.key], async () => {
      try {
        await restorePosts(groupId, [item.id]);
        toast.success(t('restored'));
        onRestored();
        await reload();
      } catch {
        toast.error(t('restoreError'));
      }
    });

  const purge = (item: TrashItem) =>
    runBusy([item.key], async () => {
      try {
        await purgePosts(groupId, [item.id]);
        toast.success(t('purged'));
        await reload();
      } catch {
        toast.error(t('purgeError'));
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
      <p className="text-xs text-[var(--text-tertiary)]">{t('retentionNote')}</p>
      <ListMotion
        as="ul"
        ids={items.map((item) => item.key)}
        scope={groupId}
        className="surface divide-y divide-[var(--border-subtle)] rounded-xl"
        whenEmpty={
          <div className="motion-fade-in empty-state surface">
            <div className="empty-state-icon">
              <Trash2 size={40} />
            </div>
            <h3 className="empty-state-title">{t('empty')}</h3>
          </div>
        }
      >
        {items.map((item) => {
          const left = daysLeft(item.purgeAfter);
          const isBusy = busyKeys.has(item.key);
          return (
            <li key={item.key} data-motion-id={item.key} data-busy={isBusy || undefined} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">{item.title || postsT('untitled')}</p>
                <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                  {t('deletedAt', {value: formatDateTime(item.deletedAt, locale, '—')})}
                  {left != null && <> · {left === 0 ? t('purgeSoon') : t('daysLeft', {count: left})}</>}
                </p>
              </div>
              <div className="flex gap-2">
                {canRestore && (
                  <Button size="sm" startIcon={<RotateCcw size={14} />} disabled={isBusy} onClick={() => void restore(item)}>
                    {t('restore')}
                  </Button>
                )}
                {canPurge && (
                  <Button size="sm" variant="danger" startIcon={<Trash2 size={14} />} disabled={isBusy} onClick={() => setPurgeTarget(item)}>
                    {t('purge')}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ListMotion>

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        title={t('purgeTitle')}
        message={t('purgeMessage')}
        onCancel={() => setPurgeTarget(null)}
        onConfirm={() => {
          if (purgeTarget) void purge(purgeTarget);
        }}
      />
    </div>
  );
}
