'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { getStarred, starFile, unstarFile, requestDownload, buildDownloadUrl } from '@/lib/api/files';
import { starFolder, unstarFolder } from '@/lib/api/folders';
import { translateFileApiError } from '@/lib/i18n/files';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { usePagedDualList } from '@/hooks/usePagedDualList';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { Star } from 'lucide-react';
import FileTable from '@/components/files/FileTable';
import FileDetailSheet from '@/components/files/FileDetailSheet';
import { similarFilesAction } from '@/components/files/entryActions';
import { useShareDialog } from '@/components/files/useShareDialog';
import PreviewModal from '@/components/files/PreviewModal';
import { type ActionMenuItem } from '@/components/files/EntryActionsMenu';
import { entryKey, toFileEntries, toFolderEntries, type FsEntry } from '@/components/files/entryTypes';

const PAGE_SIZE = 20;

export default function StarredView() {
  const t = useTranslations('files');
  const locale = useLocale();
  const router = useRouter();
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const { busyKeys, runBusy } = useBusyKeys();
  const { shareItems, shareDialog } = useShareDialog();

  const {
    listA: folders,
    listB: files,
    loadedCount,
    isInitialLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    reset: refetch,
  } = usePagedDualList(
    async (offset, limit) => {
      try {
        const response = await getStarred(offset, limit);
        return {
          listA: response.data.folders,
          listB: response.data.files,
          totalA: response.data.folder_total,
          totalB: response.data.file_total,
        };
      } catch (error) {
        toast.error(translateFileApiError(t, error, 'errors.default'));
        throw error;
      }
    },
    PAGE_SIZE,
    []
  );

  const entries = useMemo<FsEntry[]>(() => [...toFolderEntries(folders), ...toFileEntries(files)], [folders, files]);
  const fileEntries = useMemo(() => toFileEntries(files), [files]);

  const handleOpenFolder = (id: string, scope: 'private' | 'group') => {
    // Starred entries carry no group_id (backend limitation — the starred/list
    // endpoint doesn't return which group a group-scoped item belongs to), so
    // a group folder can't be routed to reliably from here. Only private
    // folders can be navigated into directly; browse group folders from the
    // group's own Files section instead.
    if (scope === 'private') router.push(`/${locale}/files/folder/${encodeURIComponent(id)}`);
  };

  const handleToggleStar = (entry: FsEntry) =>
    runBusy([entryKey(entry)], async () => {
      try {
        if (entry.kind === 'file') await unstarFile(entry.id);
        else await unstarFolder(entry.id);
        await refetch();
      } catch (error) {
        toast.error(translateFileApiError(t, error, 'errors.default'));
      }
    });

  const buildActionItems = (entry: FsEntry): ActionMenuItem[] => [
    ...(entry.kind === 'file'
      ? [{
          key: 'download',
          label: t('detail.download'),
          onSelect: async () => {
            try {
              const response = await requestDownload(entry.id);
              window.location.href = buildDownloadUrl(response.data.download_token);
            } catch (error) {
              toast.error(translateFileApiError(t, error, 'errors.default'));
            }
          },
        }, similarFilesAction(entry, t('table.findSimilar'))]
      : []),
    ...shareItems(entry),
    {
      key: 'unstar',
      label: t('table.unstar'),
      icon: <Star size={16} strokeWidth={1.75} className="fill-[var(--accent)] text-[var(--accent)]" />,
      onSelect: () => void handleToggleStar(entry),
    },
  ];

  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">{t('subnav.starred')}</h1>
      {isInitialLoading ? (
        <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
      ) : (
        <FileTable
          entries={entries}
          scope={String(loadedCount)}
          busyKeys={busyKeys}
          whenEmpty={<EmptyState icon={<Star size={24} strokeWidth={1.5} />}>{t('starred.emptyText')}</EmptyState>}
          selectedIds={new Set()}
          onToggleSelect={() => undefined}
          onOpenFile={setSelectedFileId}
          onOpenFolder={(id) => {
            const folder = folders.find((f) => f.id === id);
            if (folder) handleOpenFolder(id, folder.scope);
          }}
          onToggleStar={handleToggleStar}
          getActionItems={buildActionItems}
          selectable={false}
        />
      )}
      {hasMore && (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" loading={isLoadingMore} onClick={loadMore}>{t('table.loadMore')}</Button>
        </div>
      )}
      <FileDetailSheet
        fileId={selectedFileId}
        onClose={() => setSelectedFileId(null)}
        onDeleted={() => { setSelectedFileId(null); void refetch(); }}
        onChanged={refetch}
        onPreview={setPreviewFileId}
      />
      {shareDialog}
      <PreviewModal
        files={fileEntries}
        currentFileId={previewFileId}
        onNavigate={setPreviewFileId}
        onClose={() => setPreviewFileId(null)}
        onOpenDetails={(fileId) => { setPreviewFileId(null); setSelectedFileId(fileId); }}
      />
    </section>
  );
}
