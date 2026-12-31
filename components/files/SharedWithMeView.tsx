'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Users } from 'lucide-react';
import {
  getSharedWithMe, getSharedWithMeFiles, requestDownload, buildDownloadUrl,
  type SharedFileEntry, type SharedFilesFilter, type SharedFilesListResponse,
} from '@/lib/api/files';
import type { FolderListEntry } from '@/lib/api/folders';
import { translateFileApiError } from '@/lib/i18n/files';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import FileTable from '@/components/files/FileTable';
import FileDetailSheet from '@/components/files/FileDetailSheet';
import { similarFilesAction } from '@/components/files/entryActions';
import { useShareDialog } from '@/components/files/useShareDialog';
import FolderDetailSheet from '@/components/files/FolderDetailSheet';
import { type ActionMenuItem } from '@/components/files/EntryActionsMenu';
import { toFileEntries, toFolderEntries, type FsEntry } from '@/components/files/entryTypes';

const PAGE_SIZE = 20;
const SELECT_CLASS = 'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]';

type Facets = SharedFilesListResponse['facets'];

export interface SharedWithMeViewProps {
  /** When set, shows only the files shared with this group (group page). */
  groupId?: string;
}

export default function SharedWithMeView({ groupId }: SharedWithMeViewProps = {}) {
  const t = useTranslations('files');
  const locale = useLocale();
  const router = useRouter();
  const { shareItems, shareDialog } = useShareDialog();
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [filter, setFilter] = useState<SharedFilesFilter>({ sort: 'shared_at', order: 'desc', ...(groupId ? { group_id: groupId } : {}) });
  const [search, setSearch] = useState('');
  // Encoded ids change on every response, so the dropdowns are keyed by name; the id sent is the one from the facet that was picked.
  const [groupName, setGroupName] = useState('');
  const [sharedByName, setSharedByName] = useState('');
  const [files, setFiles] = useState<SharedFileEntry[]>([]);
  const [folders, setFolders] = useState<FolderListEntry[]>([]);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Debounce the free-text search into the filter.
  useEffect(() => {
    const timer = setTimeout(() => setFilter((current) => ({ ...current, q: search.trim() || undefined })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fail = useCallback((error: unknown) => toast.error(translateFileApiError(t, error, 'errors.default')), [t]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    getSharedWithMeFiles(filter, 0, PAGE_SIZE)
      .then((response) => {
        if (cancelled) return;
        setFiles(response.data.files);
        setTotal(response.data.total);
        setFacets(response.data.facets);
      })
      .catch(fail)
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [filter, fail]);

  const filterActive = Boolean(filter.source || (!groupId && filter.group_id) || filter.shared_by_user_id || filter.mime_type || filter.q || filter.shared_from || filter.shared_to);

  // The detailed endpoint is files-only; folders still come from the aggregate list (hidden while filtering).
  useEffect(() => {
    if (groupId) return;
    getSharedWithMe(0, 100).then((response) => setFolders(response.data.folders)).catch(() => setFolders([]));
  }, [groupId]);

  const loadMore = async () => {
    setIsLoadingMore(true);
    try {
      const response = await getSharedWithMeFiles(filter, files.length, PAGE_SIZE);
      setFiles((current) => [...current, ...response.data.files]);
      setTotal(response.data.total);
    } catch (error) {
      fail(error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const update = (patch: Partial<SharedFilesFilter>) => setFilter((current) => ({ ...current, ...patch }));
  const clearFilters = () => { setSearch(''); setGroupName(''); setSharedByName(''); setFilter({ sort: 'shared_at', order: 'desc', ...(groupId ? { group_id: groupId } : {}) }); };

  const sourcesById = useMemo(() => new Map(files.map((file) => [file.id, file])), [files]);

  const entries = useMemo<FsEntry[]>(() => [
    ...(filterActive ? [] : toFolderEntries(folders)),
    ...toFileEntries(files.map((file) => ({
      id: file.id,
      original_name: file.original_name,
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      scope: 'private' as const,
      uploaded_at: file.uploaded_at,
      is_owner: false,
      can_share: file.can_share,
      folder_id: file.folder_id,
      is_starred: false,
    }))),
  ], [files, folders, filterActive]);

  // Group names per file, straight from `sources[]` (no extra calls). Hidden on the group page, which is already one group.
  const groupsByFileId = useMemo<Record<string, string[]>>(() => Object.fromEntries(files.map((file) => [
    file.id,
    [...new Set(file.sources.map((source) => source.group_name).filter((name): name is string => Boolean(name)))],
  ])), [files]);

  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(locale);

  const openFolder = (id: string) => router.push(`/${locale}/files/folder/${encodeURIComponent(id)}`);

  const buildActionItems = (entry: FsEntry): ActionMenuItem[] =>
    entry.kind === 'file'
      ? [{
          key: 'download',
          label: t('detail.download'),
          onSelect: async () => {
            try {
              const response = await requestDownload(entry.id);
              window.location.href = buildDownloadUrl(response.data.download_token);
            } catch (error) {
              fail(error);
            }
          },
        }, ...shareItems(entry), similarFilesAction(entry, t('table.findSimilar'))]
      : [
          { key: 'open', label: t('table.open'), onSelect: () => openFolder(entry.id) },
          { key: 'details', label: t('preview.details'), onSelect: () => setSelectedFolderId(entry.id) },
          ...shareItems(entry),
        ];

  const selectedFile = selectedFileId ? sourcesById.get(selectedFileId) : undefined;

  if (!isLoading && !filterActive && entries.length === 0) {
    return (
      <section className="space-y-4">
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">{groupId ? t('sharedWithMe.groupTitle') : t('subnav.sharedWithMe')}</h1>
        <EmptyState icon={<Users size={24} strokeWidth={1.5} />}>{groupId ? t('sharedWithMe.groupEmptyText') : t('sharedWithMe.emptyText')}</EmptyState>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">{groupId ? t('sharedWithMe.groupTitle') : t('subnav.sharedWithMe')}</h1>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('sharedWithMe.filters.search')}
          aria-label={t('sharedWithMe.filters.search')}
          className={`${SELECT_CLASS} min-w-[12rem] flex-1`}
        />
        <select aria-label={t('sharedWithMe.filters.source')} className={SELECT_CLASS} value={filter.source ?? ''} onChange={(e) => update({ source: (e.target.value || undefined) as SharedFilesFilter['source'] })}>
          <option value="">{t('sharedWithMe.filters.allSources')}</option>
          {(facets?.sources ?? []).map((item) => (
            <option key={item.source} value={item.source}>{t(`sharedWithMe.sourceType.${item.source}` as never)} ({item.file_count})</option>
          ))}
        </select>
        {!groupId && <select aria-label={t('sharedWithMe.filters.group')} className={SELECT_CLASS} value={groupName} onChange={(e) => { setGroupName(e.target.value); update({ group_id: facets?.groups.find((g) => g.group_name === e.target.value)?.group_id }); }}>
          <option value="">{t('sharedWithMe.filters.allGroups')}</option>
          {(facets?.groups ?? []).map((item) => <option key={item.group_name} value={item.group_name}>{item.group_name} ({item.file_count})</option>)}
        </select>}
        <select aria-label={t('sharedWithMe.filters.sharedBy')} className={SELECT_CLASS} value={sharedByName} onChange={(e) => { setSharedByName(e.target.value); update({ shared_by_user_id: facets?.shared_by.find((u) => u.username === e.target.value)?.user_id }); }}>
          <option value="">{t('sharedWithMe.filters.anyone')}</option>
          {(facets?.shared_by ?? []).map((item) => <option key={item.username} value={item.username}>{item.username} ({item.file_count})</option>)}
        </select>
        <select aria-label={t('sharedWithMe.filters.type')} className={SELECT_CLASS} value={filter.mime_type ?? ''} onChange={(e) => update({ mime_type: e.target.value || undefined })}>
          <option value="">{t('sharedWithMe.filters.allTypes')}</option>
          <option value="image/">{t('sharedWithMe.filters.images')}</option>
          <option value="application/pdf">{t('sharedWithMe.filters.pdf')}</option>
          <option value="text/">{t('sharedWithMe.filters.text')}</option>
        </select>
        <input type="date" aria-label={t('sharedWithMe.filters.from')} title={t('sharedWithMe.filters.from')} className={SELECT_CLASS} value={filter.shared_from?.slice(0, 10) ?? ''} onChange={(e) => update({ shared_from: e.target.value ? `${e.target.value}T00:00:00` : undefined })} />
        <input type="date" aria-label={t('sharedWithMe.filters.to')} title={t('sharedWithMe.filters.to')} className={SELECT_CLASS} value={filter.shared_to?.slice(0, 10) ?? ''} onChange={(e) => update({ shared_to: e.target.value ? `${e.target.value}T23:59:59` : undefined })} />
        <select aria-label={t('sharedWithMe.filters.sortShared')} className={SELECT_CLASS} value={filter.sort} onChange={(e) => update({ sort: e.target.value as SharedFilesFilter['sort'] })}>
          <option value="shared_at">{t('sharedWithMe.filters.sortShared')}</option>
          <option value="name">{t('sharedWithMe.filters.sortName')}</option>
          <option value="size">{t('sharedWithMe.filters.sortSize')}</option>
        </select>
        <select aria-label={t('sharedWithMe.filters.desc')} className={SELECT_CLASS} value={filter.order} onChange={(e) => update({ order: e.target.value as SharedFilesFilter['order'] })}>
          <option value="desc">{t('sharedWithMe.filters.desc')}</option>
          <option value="asc">{t('sharedWithMe.filters.asc')}</option>
        </select>
        {filterActive && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>{t('sharedWithMe.filters.clear')}</Button>}
      </div>

      {isLoading && entries.length === 0 ? (
        <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
      ) : entries.length === 0 ? (
        <p className="motion-fade-in text-sm text-[var(--text-tertiary)]">{t('sharedWithMe.filters.noResults')}</p>
      ) : (
        <FileTable
          groupsByFileId={groupId ? undefined : groupsByFileId}
          entries={entries}
          scope={`${files.length}|${JSON.stringify(filter)}`}
          isReloading={isLoading}
          selectedIds={new Set()}
          onToggleSelect={() => undefined}
          onOpenFile={setSelectedFileId}
          onOpenFolder={openFolder}
          onToggleStar={() => undefined}
          getActionItems={buildActionItems}
          selectable={false}
          starrable={false}
        />
      )}
      {files.length < total && (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" loading={isLoadingMore} disabled={isLoading} onClick={() => void loadMore()}>{t('table.loadMore')}</Button>
        </div>
      )}

      {selectedFile && (
        <ul className="space-y-1 rounded-lg border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <li className="font-medium text-[var(--text-primary)]">{selectedFile.original_name} · {selectedFile.owner.username}</li>
          {selectedFile.sources.map((source, index) => (
            <li key={`${source.type}-${index}`}>
              {t(`sharedWithMe.sourceType.${source.type}` as never)}
              {source.group_name ? ` (${source.group_name})` : ''}
              {' — '}
              {t('sharedWithMe.sourceBy', { who: source.shared_by?.username ?? selectedFile.owner.username, when: formatDate(source.shared_at) })}
              {source.expiration_date ? ` · ${t('sharedWithMe.sourceExpires', { date: formatDate(source.expiration_date) })}` : ''}
            </li>
          ))}
        </ul>
      )}

      <FileDetailSheet fileId={selectedFileId} onClose={() => setSelectedFileId(null)} readOnly />
      <FolderDetailSheet folderId={selectedFolderId} onClose={() => setSelectedFolderId(null)} readOnly />
      {shareDialog}
    </section>
  );
}
