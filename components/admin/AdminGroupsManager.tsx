'use client';

import {useCallback, useMemo, useState} from 'react';
import {useRouter} from 'next/navigation';
import toast from 'react-hot-toast';
import {useLocale, useTranslations} from 'next-intl';
import {deleteGroup, getAllGroups} from '@/lib/api/groups';
import GroupFormModal from '@/components/groups/GroupFormModal';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DataTable from '@/components/ui/DataTable';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useReloadable} from '@/hooks/useReloadable';
import {notifyGroupsChanged} from '@/hooks/useUserGroups';
import {stableKeys} from '@/lib/utils/stableKeys';

type RawObject = Record<string, unknown>;

interface GroupRow {
  id: string;
  name: string;
  description: string;
}

const readData = (payload: unknown): unknown => {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  const candidate = payload as RawObject;
  if ('data' in candidate) {
    return candidate.data;
  }

  return payload;
};

const toGroupRows = (payload: unknown): GroupRow[] => {
  const source = readData(payload);
  const arrayValue = Array.isArray(source)
    ? source
    : source && typeof source === 'object'
      ? ['groups', 'items', 'rows', 'result']
          .map((key) => (source as RawObject)[key])
          .find((value) => Array.isArray(value))
      : null;

  if (!Array.isArray(arrayValue)) {
    return [];
  }

  return arrayValue
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const row = item as RawObject;
      const id = String(row.group_id ?? row.id ?? '');
      if (!id) {
        return null;
      }

      return {
        id,
        name: String(row.group_name ?? row.name ?? id),
        description: String(row.group_description ?? row.description ?? '')
      };
    })
    .filter((row): row is GroupRow => Boolean(row));
};

const NO_ROWS: GroupRow[] = [];

const groupKey = (row: GroupRow) => row.name;

export default function AdminGroupsManager() {
  const t = useTranslations('admin');
  const [openForm, setOpenForm] = useState(false);
  const {busyKeys, runBusy} = useBusyKeys();
  /** The group in the form; `null` for a new one. */
  const [editing, setEditing] = useState<GroupRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GroupRow | null>(null);
  const router = useRouter();
  const locale = useLocale();

  const load = useCallback(async () => {
    try {
      return toGroupRows((await getAllGroups()).data);
    } catch (error) {
      toast.error(t('load_error'));
      throw error;
    }
  }, [t]);
  const {data, isInitialLoading, reload} = useReloadable(load, 'groups');
  const rows = data ?? NO_ROWS;
  const keys = stableKeys(rows, groupKey);

  const columns = useMemo(
    () => [
      {key: 'name' as const, label: t('columns.group_name')},
      {key: 'description' as const, label: t('columns.description')},
      {
        key: 'id' as const,
        label: t('columns.actions'),
        render: (value: unknown, row: GroupRow) => (
          <div className="flex gap-2">
            <Button
              className="p-2"
              variant="ghost"
              onClick={() => {
                setEditing(row);
                setOpenForm(true);
              }}
            >
              {t('edit')}
            </Button>
            <Button
              className="p-2"
              variant="ghost"
              onClick={() => router.push(`/${locale}/admin/groups/${row.id}/members`)}
            >
              {t('manage_members')}
            </Button>
            <Button
              className="p-2"
              variant="ghost"
              onClick={() => router.push(`/${locale}/admin/groups/${row.id}/role`)}
            >
              {t('manage_roles')}
            </Button>
            <Button className="p-2" variant="danger" onClick={() => setDeleteTarget(row)}>
              {t('delete')}
            </Button>
          </div>
        )
      }
    ],
    [t, router, locale]
  );

  const onDelete = () =>
    deleteTarget &&
    runBusy([groupKey(deleteTarget)], async () => {
      try {
        await deleteGroup(deleteTarget.id);
        toast.success(t('delete_success'));
        notifyGroupsChanged();
        await reload();
      } catch {
        toast.error(t('delete_error'));
      }
    });

  if (isInitialLoading) {
    return (
      <div className="space-y-3">
        <div className="hidden lg:block space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="lg:hidden space-y-3">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          className="p-2"
          onClick={() => {
            setEditing(null);
            setOpenForm(true);
          }}
        >
          {t('create_group')}
        </Button>
      </div>

      {/* ── Desktop: DataTable ── */}
      <div className="hidden lg:block">
        <DataTable columns={columns} rows={rows} rowKey={groupKey} isRowBusy={(row) => busyKeys.has(groupKey(row))} />
      </div>

      {/* ── Mobile/Tablet: Card list ── */}
      <ListMotion ids={keys} className="lg:hidden space-y-3">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
            <p className="text-sm text-[var(--text-tertiary)]">—</p>
          </div>
        ) : (
          rows.map((row, index) => (
            <div
              key={keys[index]}
              data-motion-id={keys[index]}
              data-busy={busyKeys.has(groupKey(row)) || undefined}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-hover)]"
            >
              {/* Header: icon + group name */}
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-sm font-medium text-[var(--accent)]">
                  {row.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {row.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {row.description || '—'}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                  onClick={() => {
                    setEditing(row);
                    setOpenForm(true);
                  }}
                >
                  {t('edit')}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                  onClick={() => router.push(`/${locale}/admin/groups/${row.id}/members`)}
                >
                  {t('manage_members')}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                  onClick={() => router.push(`/${locale}/admin/groups/${row.id}/role`)}
                >
                  {t('manage_roles')}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[rgba(229,72,77,0.25)] bg-[rgba(229,72,77,0.06)] px-3 py-2 text-xs font-medium text-[var(--error)] transition-colors hover:bg-[rgba(229,72,77,0.12)]"
                  onClick={() => setDeleteTarget(row)}
                >
                  {t('delete')}
                </button>
              </div>
            </div>
          ))
        )}
      </ListMotion>

      <GroupFormModal open={openForm} group={editing} onClose={() => setOpenForm(false)} onSaved={() => void reload()} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('delete_group_title')}
        message={t('delete_group_confirm')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
