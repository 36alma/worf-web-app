'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {AlertCircle, Plus, Users} from 'lucide-react';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {useReloadable} from '@/hooks/useReloadable';
import {loadUserGroups, useGroupsChanged} from '@/hooks/useUserGroups';
import {usePermissionStore} from '@/lib/store/permissionStore';
import {stableKeys} from '@/lib/utils/stableKeys';
import GroupCard from './GroupCard';
import GroupFormModal from './GroupFormModal';

/**
 * The server answers `getgroup` 20 times in 4 minutes, and a group's own page needs it too. With this many the list can
 * be loaded again after a change and there is still some left for opening a group.
 */
const MAX_DESCRIPTION_REQUESTS = 8;

const GRID_CLASS = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3';

/** The groups the signed-in user belongs to. */
export default function GroupsOverview() {
  const t = useTranslations('groups');
  const ta = useTranslations('admin');
  const canCreate = usePermissionStore((state) => state.systemPermissions['group.create'] === true);
  const [isCreating, setIsCreating] = useState(false);
  const {data: groups, isLoading, isInitialLoading, reload} = useReloadable(loadUserGroups, 'groups');
  useGroupsChanged(reload);
  const keys = stableKeys(groups ?? [], (group) => group.name);

  return (
    <section className="mx-auto w-full max-w-[1600px] space-y-6">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <h1 className="text-title text-fg">{t('title')}</h1>
        {canCreate && (
          <Button variant="primary" startIcon={<Plus size={16} strokeWidth={1.75} />} onClick={() => setIsCreating(true)}>
            {ta('create_group')}
          </Button>
        )}
      </div>

      {isInitialLoading ? (
        <div className={GRID_CLASS}>
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : groups === null ? (
        <EmptyState
          compact={false}
          icon={<AlertCircle size={20} strokeWidth={1.75} />}
          action={
            <Button size="sm" onClick={() => void reload()}>
              {t('retry')}
            </Button>
          }
        >
          {t('load_error')}
        </EmptyState>
      ) : (
        <ListMotion
          ids={keys}
          aria-busy={isLoading}
          className={GRID_CLASS}
          reveal
          whenEmpty={
            <EmptyState compact={false} icon={<Users size={20} strokeWidth={1.75} />}>
              {t('empty')}
            </EmptyState>
          }
        >
          {groups.map((group, index) => (
            <GroupCard key={keys[index]} motionId={keys[index]} group={group} loadsDescription={index < MAX_DESCRIPTION_REQUESTS} />
          ))}
        </ListMotion>
      )}

      <GroupFormModal open={isCreating} onClose={() => setIsCreating(false)} />
    </section>
  );
}
