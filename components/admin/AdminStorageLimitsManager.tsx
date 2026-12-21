'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import EntityMultiSelect, { type EntityOption } from './EntityMultiSelect';
import { getAdminUsers } from '@/lib/api/admin';
import { getAllGroups } from '@/lib/api/groups';
import { setUserStorageLimit, setGroupStorageLimit } from '@/lib/api/files';

type RawObject = Record<string, unknown>;

const readArray = (payload: unknown, knownKeys: string[]): unknown[] => {
  const source =
    payload && typeof payload === 'object' && 'data' in (payload as RawObject) ? (payload as RawObject).data : payload;
  if (Array.isArray(source)) return source;
  if (!source || typeof source !== 'object') return [];
  const found = knownKeys.map((key) => (source as RawObject)[key]).find((value) => Array.isArray(value));
  return Array.isArray(found) ? found : [];
};

const toUsers = (payload: unknown): EntityOption[] =>
  readArray(payload, ['users', 'items', 'rows'])
    .map((item): EntityOption | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as RawObject;
      const id = String(row.user_id ?? row.id ?? '').trim();
      if (!id) return null;
      const username = String(row.username ?? '').trim();
      const email = String(row.email ?? '').trim();
      return { id, label: username || email || id, sub: username && email ? email : undefined };
    })
    .filter((value): value is EntityOption => value !== null);

const toGroups = (payload: unknown): EntityOption[] =>
  readArray(payload, ['groups', 'items', 'rows', 'result'])
    .map((item): EntityOption | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as RawObject;
      const id = String(row.group_id ?? row.id ?? '').trim();
      if (!id) return null;
      return { id, label: String(row.group_name ?? row.name ?? id) };
    })
    .filter((value): value is EntityOption => value !== null);

type LimitKind = 'user' | 'group';

interface LimitSectionProps {
  kind: LimitKind;
  options: EntityOption[];
}

function LimitSection({ kind, options }: LimitSectionProps) {
  const t = useTranslations('files');
  const [ids, setIds] = useState<string[]>([]);
  const [limitMb, setLimitMb] = useState('');
  const [noLimit, setNoLimit] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    if (ids.length === 0) return;
    const limitBytes = noLimit ? null : Math.round(Number(limitMb) * 1024 * 1024);
    if (!noLimit && (!limitMb || Number.isNaN(limitBytes) || (limitBytes ?? 0) <= 0)) return;

    const apply = kind === 'user' ? setUserStorageLimit : setGroupStorageLimit;
    setIsSaving(true);
    const results = await Promise.allSettled(ids.map((id) => apply(id, limitBytes)));
    const failedIds = ids.filter((_, index) => results[index].status === 'rejected');
    const okCount = ids.length - failedIds.length;
    if (failedIds.length === 0) {
      toast.success(okCount > 1 ? t('admin.bulkSuccess', { count: okCount }) : t('admin.saveSuccess'));
      setIds([]);
      setLimitMb('');
      setNoLimit(false);
    } else {
      toast.error(t('admin.bulkPartial', { ok: okCount, failed: failedIds.length }));
      setIds(failedIds);
    }
    setIsSaving(false);
  };

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
        {t(kind === 'user' ? 'admin.userLimitLabel' : 'admin.groupLimitLabel')}
      </h2>
      <div>
        <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
          {t(kind === 'user' ? 'admin.usersLabel' : 'admin.groupsLabel')}
        </label>
        <EntityMultiSelect
          options={options}
          selectedIds={ids}
          onChange={setIds}
          placeholder={t(kind === 'user' ? 'admin.searchPlaceholder' : 'admin.groupSearchPlaceholder')}
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
            {t('admin.limitMbLabel')}
          </label>
          <input
            type="number"
            min={1}
            disabled={noLimit}
            value={limitMb}
            onChange={(event) => setLimitMb(event.target.value)}
            className="w-32 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none disabled:opacity-50"
          />
        </div>
        <label className="mb-2 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" checked={noLimit} onChange={(event) => setNoLimit(event.target.checked)} />
          {t('admin.noLimitLabel')}
        </label>
        <Button type="button" variant="primary" loading={isSaving} disabled={ids.length === 0} onClick={save}>
          {ids.length > 1 ? t('admin.saveCount', { count: ids.length }) : t('admin.save')}
        </Button>
      </div>
    </section>
  );
}

export default function AdminStorageLimitsManager() {
  const t = useTranslations('files');

  const [users, setUsers] = useState<EntityOption[]>([]);
  const [groups, setGroups] = useState<EntityOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [usersResponse, groupsResponse] = await Promise.all([getAdminUsers(undefined, 200), getAllGroups()]);
        if (!mounted) return;
        setUsers(toUsers(usersResponse));
        setGroups(toGroups(groupsResponse));
      } catch {
        if (mounted) {
          toast.error(t('errors.default'));
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [t]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">{t('admin.title')}</h1>
      <LimitSection kind="user" options={users} />
      <LimitSection kind="group" options={groups} />
    </div>
  );
}
