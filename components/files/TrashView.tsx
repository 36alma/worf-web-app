'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Folder, RotateCcw, Trash2 } from 'lucide-react';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EntryActionsMenu, { type ActionMenuItem } from './EntryActionsMenu';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import { getTrash, restoreFile, permanentDeleteFile, type FileInTrashOut } from '@/lib/api/files';
import { getFolderTrash, restoreFolder, permanentDeleteFolder, type FolderInTrashOut } from '@/lib/api/folders';
import { translateFileApiError } from '@/lib/i18n/files';
import { translateFolderApiError } from '@/lib/i18n/folders';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { usePagedDualList } from '@/hooks/usePagedDualList';
import { formatFileSize, formatMimeType, formatUploadedAt } from '@/lib/utils/formatFiles';

type TrashEntry = ({ kind: 'file' } & FileInTrashOut) | ({ kind: 'folder' } & FolderInTrashOut);

const PAGE_SIZE = 20;

/** Tells a deleted entry apart from the others in every response; its `id` is a new one each time. */
const trashKey = (entry: TrashEntry): string => `${entry.kind}|${entry.deleted_at}|${entry.kind === 'file' ? entry.original_name : entry.name}`;

export default function TrashView() {
  const t = useTranslations('files');
  const tf = useTranslations('folders');

  const [deleteTarget, setDeleteTarget] = useState<TrashEntry | null>(null);
  const { busyKeys, runBusy } = useBusyKeys();

  const {
    listA: fileItems,
    listB: folderItems,
    loadedCount,
    isInitialLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    reset: refetch,
  } = usePagedDualList(
    async (offset, limit) => {
      try {
        const [filesResponse, foldersResponse] = await Promise.all([getTrash(offset, limit), getFolderTrash(offset, limit)]);
        return {
          listA: filesResponse.data.items,
          listB: foldersResponse.data.items,
          totalA: filesResponse.data.total,
          totalB: foldersResponse.data.total,
        };
      } catch (error) {
        toast.error(translateFileApiError(t, error, 'errors.default'));
        throw error;
      }
    },
    PAGE_SIZE,
    []
  );

  const entries: TrashEntry[] = [
    ...folderItems.map((item) => ({ kind: 'folder' as const, ...item })),
    ...fileItems.map((item) => ({ kind: 'file' as const, ...item })),
  ];

  const handleRestore = (entry: TrashEntry) =>
    runBusy([trashKey(entry)], async () => {
      try {
        if (entry.kind === 'file') {
          await restoreFile(entry.id);
          toast.success(t('toasts.restoreSuccess'));
        } else {
          await restoreFolder(entry.id);
          toast.success(tf('toasts.restoreSuccess'));
        }
        await refetch();
      } catch (error) {
        toast.error(entry.kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default'));
      }
    });

  const handlePermanentDelete = (entry: TrashEntry) =>
    runBusy([trashKey(entry)], async () => {
      try {
        if (entry.kind === 'file') {
          await permanentDeleteFile(entry.id);
          toast.success(t('toasts.permanentDeleteSuccess'));
        } else {
          await permanentDeleteFolder(entry.id);
          toast.success(tf('toasts.permanentDeleteSuccess'));
        }
        await refetch();
      } catch (error) {
        toast.error(entry.kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default'));
      }
    });

  const typeOf = (row: TrashEntry) => (row.kind === 'folder' ? t('table.folderType') : formatMimeType(row.mime_type));

  const columns: Column<TrashEntry>[] = [
    {
      key: 'name',
      label: t('table.name'),
      // Like in `FileTable`: a long name is cut short, and phones have the other columns under it.
      className: 'w-full max-w-0 max-md:pl-3 max-md:pr-0 md:min-w-[12rem]',
      render: (_value, row) => {
        const name = row.kind === 'file' ? row.original_name : row.name;
        return (
          <span className="flex items-center gap-2">
            {row.kind === 'folder' && <Folder size={16} strokeWidth={1.5} className="shrink-0 text-[var(--text-tertiary)]" />}
            <span className="min-w-0">
              <span className="max-md:line-clamp-2 max-md:[overflow-wrap:anywhere] md:block md:truncate" title={name}>{name}</span>
              <span className="flex flex-wrap gap-x-3 text-xs text-[var(--text-tertiary)] md:hidden">
                <span>{row.kind === 'folder' ? typeOf(row) : `${typeOf(row)} · ${formatFileSize(row.size_bytes)}`}</span>
                {row.deleted_at && <span>{t('trash.table.deletedAt')}: {formatUploadedAt(row.deleted_at)}</span>}
              </span>
            </span>
          </span>
        );
      },
    },
    { key: 'type', label: t('table.type'), className: 'whitespace-nowrap max-md:hidden', render: (_value, row) => typeOf(row) },
    { key: 'size', label: t('table.size'), className: 'whitespace-nowrap max-md:hidden', render: (_value, row) => (row.kind === 'folder' ? '-' : formatFileSize(row.size_bytes)) },
    { key: 'deletedAt', label: t('trash.table.deletedAt'), className: 'whitespace-nowrap max-md:hidden', render: (_value, row) => (row.deleted_at ? formatUploadedAt(row.deleted_at) : '-') },
  ];

  const getActionItems = (entry: TrashEntry): ActionMenuItem[] => [
    {
      key: 'restore',
      label: t('trash.restore'),
      icon: <RotateCcw size={16} strokeWidth={1.75} />,
      onSelect: () => void handleRestore(entry),
    },
    {
      key: 'permanentDelete',
      label: t('trash.permanentDelete'),
      icon: <Trash2 size={16} strokeWidth={1.75} />,
      variant: 'danger',
      onSelect: () => setDeleteTarget(entry),
    },
  ];

  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">{t('trash.title')}</h1>
      <p className="text-xs text-[var(--text-tertiary)]">{tf('trashHelperText')}</p>

      {isInitialLoading ? (
        <div className="space-y-2">
          <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
          <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={entries}
          rowKey={trashKey}
          scope={String(loadedCount)}
          isRowBusy={(row) => busyKeys.has(trashKey(row))}
          whenEmpty={<EmptyState>{t('trash.emptyText')}</EmptyState>}
          actionsLabel={t('table.actions')}
          rowActions={(row) => (
            <EntryActionsMenu
              items={getActionItems(row)}
              triggerLabel={t('table.actions')}
              sheetTitle={t('table.actions')}
              orientation="horizontal"
            />
          )}
        />
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" loading={isLoadingMore} onClick={loadMore}>{t('table.loadMore')}</Button>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('trash.confirmPermanentTitle')}
        message={deleteTarget?.kind === 'folder' ? tf('confirmPermanentDelete.message') : t('trash.confirmPermanentMessage')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handlePermanentDelete(deleteTarget);
        }}
      />
    </section>
  );
}
