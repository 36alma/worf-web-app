'use client';

import {useCallback, useEffect, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import toast from 'react-hot-toast';
import {AlertCircle, Bell} from 'lucide-react';
import SideSheet from '@/components/ui/SideSheet';
import EmptyState from '@/components/ui/EmptyState';
import ListMotion from '@/components/ui/ListMotion';
import TaskDetailModal from '@/components/groups/tasks/TaskDetailModal';
import type {Task} from '@/components/groups/tasks/types';
import InboxFilterTabs from './InboxFilterTabs';
import InboxItem from './InboxItem';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useInboxList} from '@/hooks/useInboxList';
import {useGroupContext} from '@/hooks/useGroupContext';
import {getTask} from '@/lib/api/tasks';
import {translateNotificationApiError} from '@/lib/i18n/notifications';
import {normalizeGroupId} from '@/lib/utils/groupId';
import {toTaskModalPermissions} from '@/lib/utils/dashboardTasks';
import {inboxItemKey} from '@/lib/utils/inbox';
import {stableKeys} from '@/lib/utils/stableKeys';
import type {InboxFilter, InboxItem as InboxItemType} from '@/lib/types/notifications';

export interface InboxPanelProps {
  open: boolean;
  onClose: () => void;
  /** Called whenever an action may have changed the unread count, so the bell can refetch right away. */
  onChanged: () => void;
}

/** Review-request notifications (sent to reviewers); decisions and comments go to the author and open the post. */
const isPostReviewRequest = (notificationType: string) => /REVIEW/i.test(notificationType) && /(REQUEST|SUBMIT|PENDING)/i.test(notificationType);

export default function InboxPanel({open, onClose, onChanged}: InboxPanelProps) {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const router = useRouter();

  const [filter, setFilter] = useState<InboxFilter>('all');
  const {busyKeys, runBusy} = useBusyKeys();

  const {items, pages, hasMore, loadingMore, failed, loadMore, reload, markRead, toggleArchive, remove, performAction} =
    useInboxList({enabled: open, filter});
  const keys = stableKeys(items ?? [], inboxItemKey);

  // The task a row asked to open, and the record once it has been fetched.
  const [openTask, setOpenTask] = useState<{rowKey: string; group_id: string; task_id: string} | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const groupContext = useGroupContext(openTask?.group_id ?? null);
  const isTaskReady = task !== null && !groupContext.loading;

  useEffect(() => {
    if (!openTask) {
      setTask(null);
      return;
    }
    let mounted = true;
    getTask({group_id: openTask.group_id, task_id: openTask.task_id})
      .then(({data}) => {
        if (!mounted) return;
        const loaded = (data?.task ?? data) as Task & {task_id?: string};
        setTask({...loaded, id: loaded.id || loaded.task_id || openTask.task_id});
      })
      .catch(() => {
        if (!mounted) return;
        toast.error(t('errors.api.404'));
        setOpenTask(null);
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTask]);

  const navigateToEntity = useCallback(
    (target: {entity_type: string; entity_id: string; group_id: string | null}, notificationType: string, rowKey: string) => {
      if (target.entity_type === 'post') {
        onClose();
        const base = target.group_id
          ? `/${locale}/groups/${encodeURIComponent(normalizeGroupId(target.group_id))}/posts`
          : `/${locale}/posts`;
        // A pending post is visible to its author only, so reviewers land on the review queue instead.
        router.push(isPostReviewRequest(notificationType) ? `${base}?view=review` : `${base}/${encodeURIComponent(target.entity_id)}`);
        return;
      }
      if (!target.group_id) return;
      const groupPath = encodeURIComponent(normalizeGroupId(target.group_id));
      if (target.entity_type === 'task') {
        setOpenTask({rowKey, group_id: normalizeGroupId(target.group_id), task_id: target.entity_id});
        return;
      }
      onClose();
      if (target.entity_type === 'minutes') {
        router.push(`/${locale}/groups/${groupPath}/minutes/${encodeURIComponent(target.entity_id)}`);
      } else if (target.entity_type === 'poll') {
        router.push(`/${locale}/groups/${groupPath}/polls/${encodeURIComponent(target.entity_id)}`);
      } else if (target.entity_type === 'event') {
        // No deep-link to a single event yet — land on the group's calendar.
        router.push(`/${locale}/groups/${groupPath}/calendar`);
      }
    },
    [locale, onClose, router]
  );

  const handleOpen = (item: InboxItemType, key: string) =>
    runBusy([key], async () => {
      try {
        const response = await performAction(item.notification_id, 'OPEN');
        onChanged();
        const target =
          response?.target ?? (item.entity && {entity_type: item.entity.type, entity_id: item.entity.id, group_id: item.group_id});
        if (target) navigateToEntity(target, item.notification_type, key);
      } catch (error) {
        toast.error(translateNotificationApiError(t, error, 'action_error_generic'));
      }
    });

  const handleAction = (item: InboxItemType, key: string, action: 'ACCEPT' | 'DECLINE') =>
    runBusy([key], async () => {
      try {
        await performAction(item.notification_id, action);
        onChanged();
      } catch (error) {
        toast.error(translateNotificationApiError(t, error, 'action_error_generic'));
      }
    });

  /** The row stays dimmed until the list shows the change. */
  const handleChange = (key: string, change: () => Promise<void>) =>
    runBusy([key], async () => {
      try {
        await change();
        onChanged();
      } catch {
        toast.error(t('error_generic'));
      }
    });

  const handleLoadMore = async () => {
    try {
      await loadMore();
    } catch {
      toast.error(t('error_generic'));
    }
  };

  return (
    <>
      <SideSheet open={open} onClose={onClose} title={t('title')}>
        <div className="space-y-3">
          <InboxFilterTabs value={filter} onChange={setFilter} />

          {failed ? (
            <EmptyState
              icon={<AlertCircle size={20} strokeWidth={1.75} />}
              action={
                <button type="button" onClick={() => void reload()} className="rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
                  {t('retry')}
                </button>
              }
            >
              {t('error_generic')}
            </EmptyState>
          ) : items === null ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-shimmer h-20 w-full rounded-md" />
              ))}
            </div>
          ) : (
            <>
              <ListMotion
                as="ul"
                ids={keys}
                scope={`${filter}|${pages}`}
                className="space-y-2"
                whenEmpty={<EmptyState icon={<Bell size={20} strokeWidth={1.75} />}>{t(`empty_${filter}`)}</EmptyState>}
              >
                {items.map((item, index) => {
                  const key = keys[index];
                  return (
                    <InboxItem
                      key={key}
                      motionId={key}
                      item={item}
                      busy={busyKeys.has(key) || (openTask?.rowKey === key && !isTaskReady)}
                      onOpen={() => void handleOpen(item, key)}
                      onAccept={() => void handleAction(item, key, 'ACCEPT')}
                      onDecline={() => void handleAction(item, key, 'DECLINE')}
                      onToggleRead={() => void handleChange(key, () => markRead([item.notification_id], !item.read))}
                      onToggleArchive={() => void handleChange(key, () => toggleArchive([item.notification_id], !item.archived))}
                      onDelete={() => void handleChange(key, () => remove([item.notification_id]))}
                    />
                  );
                })}
              </ListMotion>
              {hasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="rounded-md px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    {loadingMore ? t('loading_more') : t('load_more')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </SideSheet>

      {/* Rendered above the SideSheet so a task row can be opened without leaving the Inbox. */}
      <TaskDetailModal
        open={!!openTask && isTaskReady}
        onClose={() => setOpenTask(null)}
        task={task}
        groupId={openTask?.group_id ?? ''}
        permissions={toTaskModalPermissions(groupContext.hasPermission)}
        groupUsers={groupContext.groupUsers}
        groupUsersLoading={groupContext.groupUsersLoading}
        sprints={groupContext.sprints}
      />
    </>
  );
}
