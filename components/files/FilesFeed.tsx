'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
  type DropAnimation,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { File, Folder, FolderPlus, FolderUp, FileUp, Plus, Star } from 'lucide-react';
import { LayoutGrid, List, ListChecks, RefreshCw, Search, X, Users } from 'lucide-react';
import { listFiles, getStorageUsage, requestDownload, buildDownloadUrl, deleteFile, renameFile, starFile, unstarFile, moveFile, type FileListItem } from '@/lib/api/files';
import { listFolder, createFolder, deleteFolder, renameFolder, starFolder, unstarFolder, moveFolder } from '@/lib/api/folders';
import { translateFileApiError } from '@/lib/i18n/files';
import { translateFolderApiError } from '@/lib/i18n/folders';
import { cn } from '@/lib/utils/cn';
import { getFileCategory, formatFileSize, type FileCategory } from '@/lib/utils/formatFiles';
import { fromDataTransfer, fromFileList, summarizePending, type PendingUpload, type PendingUploadSummary } from '@/lib/utils/uploadTree';
import { markForbidden, isForbidden } from '@/lib/permissions/filesGuard';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { useLingering } from '@/hooks/useLingering';
import { usePagedDualList } from '@/hooks/usePagedDualList';
import { useUploadQueue } from '@/hooks/useUploadQueue';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTouchInput } from '@/hooks/useTouchInput';
import Button from '@/components/ui/Button';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuSeparator } from '@/components/ui/ContextMenu';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import FileTable from '@/components/files/FileTable';
import { useFileGroupNames } from '@/components/files/useFileGroupNames';
import FileGrid from '@/components/files/FileGrid';
import BulkActionBar from '@/components/files/BulkActionBar';
import UploadDialog, { validateAndEnqueueFiles } from '@/components/files/UploadDialog';
import UploadProgressPanel from '@/components/files/UploadProgressPanel';
import FileDetailSheet from '@/components/files/FileDetailSheet';
import FolderDetailSheet from '@/components/files/FolderDetailSheet';
import PreviewModal from '@/components/files/PreviewModal';
import FilesBreadcrumb from '@/components/files/FilesBreadcrumb';
import NameDialog from '@/components/files/NameDialog';
import StorageUsageBar from '@/components/files/StorageUsageBar';
import ShareModal from '@/components/files/ShareModal';
import BulkShareDialog from '@/components/files/BulkShareDialog';
import MoveToFolderDialog from '@/components/files/MoveToFolderDialog';
import { announceFilesChanged, copyEntries, onFilesChanged, tooManyToCopy } from '@/components/files/copyEntries';
import { buildEntryActions, isPreviewable } from '@/components/files/entryActions';
import type { ShortcutAction } from '@/components/files/selection';
import { MOUSE_DRAG_PX, useEntrySelection } from '@/components/files/useEntrySelection';
import { useFilesShortcuts } from '@/components/files/useFilesShortcuts';
import { useViewMode, type ViewMode } from '@/components/files/useViewMode';
import { entryKey, getEntryName, toFileEntries, toFolderEntries, type FileEntry, type FolderEntry, type FsEntry } from '@/components/files/entryTypes';

type CategoryFilter = FileCategory | 'all';

/** The category filters with the names of their labels. */
const CATEGORY_TABS = [
  ['all', 'all'],
  ['document', 'documents'],
  ['image', 'images'],
  ['spreadsheet', 'spreadsheets'],
] as const;

export interface FilesFeedProps {
  mode: 'private' | 'group';
  groupId?: string;
  folderId?: string | null;
  /** Base route for breadcrumb/folder links, e.g. "/files" or "/groups/xyz/files". */
  basePath: string;
}

const PAGE_SIZE = 20;

const foldersOf = (items: readonly FsEntry[]) => items.filter((entry): entry is FolderEntry => entry.kind === 'folder');

/** An entry dropped on a folder shrinks into it. By default it would fly back to its place, as if the move had failed. */
const DROP_INTO_FOLDER: DropAnimation = {
  duration: 160,
  easing: 'ease-in',
  sideEffects: null,
  keyframes: ({ transform: { initial } }) => [
    { opacity: 1, transform: CSS.Transform.toString(initial) },
    { opacity: 0, transform: CSS.Transform.toString({ ...initial, scaleX: 0.5, scaleY: 0.5 }) },
  ],
};

export default function FilesFeed({ mode, groupId, folderId = null, basePath }: FilesFeedProps) {
  const t = useTranslations('files');
  const tf = useTranslations('folders');
  const tv = useTranslations('validation');
  const locale = useLocale();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [view, setView] = useViewMode();
  const isMobile = useMediaQuery('(max-width: 767px)');
  // Fingers get the background menu via the "New" button instead: Radix's
  // long-press on the outer trigger would also fire when pressing an entry.
  const isTouch = useTouchInput();
  const effectiveView: ViewMode = isMobile ? 'grid' : view;
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FsEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FsEntry | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<FsEntry | null>(null);
  const shownShareTarget = useLingering(shareTarget);
  const [storageRefreshKey, setStorageRefreshKey] = useState(0);
  const [activeDragEntry, setActiveDragEntry] = useState<FsEntry | null>(null);
  const [wasDroppedIntoFolder, setWasDroppedIntoFolder] = useState(false);
  const { busyKeys, runBusy } = useBusyKeys();
  /** Stars on their way to the server, by `entryKey`: shown at once, until the reloaded list is here. */
  const [savingStars, setSavingStars] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [isBulkMoveOpen, setIsBulkMoveOpen] = useState(false);
  /** What the folder picker for copying is open for. */
  const [copyItems, setCopyItems] = useState<FsEntry[] | null>(null);
  const shownCopyItems = useLingering(copyItems);
  const [isBulkShareOpen, setIsBulkShareOpen] = useState(false);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<{ pending: PendingUpload[]; summary: PendingUploadSummary; freeBytes: number | null } | null>(null);
  const dragDepth = useRef(0);

  // Not for fingers: those scroll the list, or select an entry by holding it.
  const dndSensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: MOUSE_DRAG_PX } }),
    useSensor(KeyboardSensor)
  );

  const {
    listA: subfolders,
    listB: files,
    totalA: subfolderTotal,
    totalB: fileTotal,
    loadedCount,
    isInitialLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    reset: refetch,
  } = usePagedDualList(
    async (offset, limit) => {
      try {
        const response = await listFolder({ folder_id: folderId, scope: mode, group_id: mode === 'group' ? groupId : undefined, offset, limit });
        return {
          listA: response.data.subfolders,
          listB: response.data.files,
          totalA: response.data.subfolder_total,
          totalB: response.data.file_total,
        };
      } catch (error) {
        toast.error(translateFolderApiError(tf, error, 'errors.default'));
        throw error;
      }
    },
    PAGE_SIZE,
    [mode, groupId, folderId]
  );

  const entries = useMemo<FsEntry[]>(
    () =>
      [...toFolderEntries(subfolders), ...toFileEntries(files)].map((entry) => {
        const starred = savingStars.get(entryKey(entry));
        return starred === undefined ? entry : { ...entry, is_starred: starred };
      }),
    [subfolders, files, savingStars]
  );
  // Global (private) view only: which groups each of my files is shared with. Group view is already scoped to one group.
  const fileEntries = useMemo(() => toFileEntries(files), [files]);
  const ownFiles = useMemo(() => fileEntries.filter((entry) => entry.is_owner).map((entry) => ({ id: entry.id, key: entryKey(entry) })), [fileEntries]);
  const groupsByFileId = useFileGroupNames(ownFiles, mode === 'private');

  const handleOpenFolder = (id: string) => {
    router.push(`/${locale}${basePath}/folder/${encodeURIComponent(id)}`);
  };

  const handleOpenFile = (fileId: string) => {
    const entry = fileEntries.find((file) => file.id === fileId);
    if (entry && isPreviewable(entry)) {
      setPreviewFileId(fileId);
    } else {
      setSelectedFileId(fileId);
    }
  };

  const refreshFilesAndStorage = () => {
    setStorageRefreshKey((current) => current + 1);
    return refetch();
  };

  useEffect(
    () =>
      onFilesChanged(() => {
        setStorageRefreshKey((current) => current + 1);
        void refetch();
      }),
    [refetch]
  );

  const uploadQueue = useUploadQueue({
    mode,
    groupId,
    folderId,
    onAllSettled: refreshFilesAndStorage,
  });

  const query = search.trim().toLowerCase();
  const listScope = `${loadedCount}|${category}|${query}`;
  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (entry.kind === 'folder') return !query || entry.name.toLowerCase().includes(query);
      if (category !== 'all' && getFileCategory(entry.mime_type) !== category) return false;
      if (query && !entry.original_name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [entries, query, category]);

  const selection = useEntrySelection(entries, filteredEntries);
  const { selectedEntries, selectedIds } = selection;
  const selectedFileEntries = useMemo(() => selectedEntries.filter((entry): entry is FileEntry => entry.kind === 'file'), [selectedEntries]);

  const handleToggleStar = async (entry: FsEntry) => {
    const key = entryKey(entry);
    if (savingStars.has(key)) return;
    // Optimistic flip (spec §3.5) — the reload below re-syncs with the server either way.
    setSavingStars((current) => new Map(current).set(key, !entry.is_starred));
    try {
      if (entry.kind === 'file') {
        await (entry.is_starred ? unstarFile(entry.id) : starFile(entry.id));
      } else {
        await (entry.is_starred ? unstarFolder(entry.id) : starFolder(entry.id));
      }
      await refetch();
    } catch (error) {
      toast.error(entry.kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default'));
    } finally {
      setSavingStars((current) => new Map([...current].filter(([saved]) => saved !== key)));
    }
  };

  const handleDownload = async (entry: FsEntry) => {
    if (entry.kind !== 'file') return;
    try {
      const response = await requestDownload(entry.id);
      window.location.href = buildDownloadUrl(response.data.download_token);
    } catch (error) {
      toast.error(translateFileApiError(t, error, 'errors.default'));
    }
  };

  const moveEntries = (items: FsEntry[], targetFolderId: string | null) =>
    runBusy(items.map(entryKey), async () => {
      const results = await Promise.allSettled(
        items.map((item) => (item.kind === 'file' ? moveFile(item.id, targetFolderId) : moveFolder(item.id, targetFolderId)))
      );
      const succeeded = results.filter((result) => result.status === 'fulfilled').length;
      const summary = t('bulk.moveSummary', { succeeded, total: results.length });
      if (succeeded === results.length) toast.success(summary);
      else toast.error(summary);
      selection.clear();
      await refetch();
    });

  /** Runs on while the user does something else: a large folder takes long. The entries are busy until then. */
  const copyTo = (items: FsEntry[], targetFolderId: string | null, takenNames: string[]) =>
    runBusy(items.map(entryKey), async () => {
      const total = items.length;
      const progress = (done: number) => (total === 1 ? t('copy.inProgress') : t('copy.inProgressMany', { done, total }));
      const id = toast.loading(progress(0));
      const { copied, notRenamed, problems } = await copyEntries(items, {
        targetFolderId,
        takenNames,
        label: t('copy.nameSuffix'),
        onProgress: (done) => toast.loading(progress(done), { id }),
      });
      const messages = [
        ...(total > 1 ? [t('copy.summary', { succeeded: copied, total })] : copied === 1 ? [t('copy.success')] : []),
        ...problems.map((problem) => t(`copy.errors.${problem}`)),
        ...(notRenamed > 0 ? [t('copy.notRenamed', { count: notRenamed })] : []),
      ];
      if (problems.length > 0) toast.error(messages.join(' '), { id });
      else toast.success(messages.join(' '), { id });
      announceFilesChanged();
    });

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragEntry((event.active.data.current as { entry?: FsEntry } | undefined)?.entry ?? null);
    setWasDroppedIntoFolder(false);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedEntry = (active.data.current as { entry?: FsEntry } | undefined)?.entry;
    setActiveDragEntry(null);
    if (!over || !draggedEntry) return;
    const targetFolderId = (over.data.current as { folderId?: string | null } | undefined)?.folderId;
    if (targetFolderId === undefined) return;
    if (draggedEntry.kind === 'folder' && draggedEntry.id === targetFolderId) return;
    const items = selectedIds.has(draggedEntry.id) ? selectedEntries : [draggedEntry];
    setWasDroppedIntoFolder(true);
    void moveEntries(items, targetFolderId);
  };

  const handleBulkDownload = async () => {
    setIsBulkBusy(true);
    try {
      await Promise.allSettled(selectedFileEntries.map((entry) => handleDownload(entry)));
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    setIsBulkBusy(true);
    try {
      await runBusy(selectedEntries.map(entryKey), async () => {
        const results = await Promise.allSettled(
          selectedEntries.map((entry) => (entry.kind === 'file' ? deleteFile(entry.id) : deleteFolder(entry.id)))
        );
        const succeeded = results.filter((result) => result.status === 'fulfilled').length;
        const summary = t('bulk.deleteSummary', { succeeded, total: results.length });
        if (succeeded === results.length) toast.success(summary);
        else toast.error(summary);
        setIsBulkDeleteConfirmOpen(false);
        selection.clear();
        await refreshFilesAndStorage();
      });
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleBulkMove = async (targetFolderId: string | null) => {
    await moveEntries(selectedEntries, targetFolderId);
  };

  const handleRenameSubmit = async (name: string) => {
    if (!renameTarget) return;
    try {
      if (renameTarget.kind === 'file') {
        await renameFile(renameTarget.id, name);
      } else {
        await renameFolder(renameTarget.id, name);
      }
      toast.success(t('toasts.renameSuccess'));
      void refetch();
    } catch (error) {
      toast.error(renameTarget.kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default'));
      throw error;
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await runBusy([entryKey(deleteTarget)], async () => {
      try {
        if (deleteTarget.kind === 'file') {
          await deleteFile(deleteTarget.id);
          toast.success(t('toasts.deleteSuccess'));
        } else {
          await deleteFolder(deleteTarget.id);
          toast.success(tf('toasts.deleteSuccess'));
        }
        await refreshFilesAndStorage();
      } catch (error) {
        toast.error(deleteTarget.kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default'));
      }
    });
  };

  const folderInputRef = useRef<HTMLInputElement>(null);

  // Recreates the directory tree of `pending` under the current folder, then
  // queues each file into its matching folder. Folders are created parent-first
  // and cached by relative path so shared ancestors are only created once.
  const uploadPending = async (pending: PendingUpload[]) => {
    const folderIds = new Map<string, string | null>([['', folderId]]);
    try {
      for (const { file, dir } of pending) {
        let path = '';
        for (const part of dir) {
          const parentPath = path;
          path = path ? `${path}/${part}` : part;
          if (folderIds.has(path)) continue;
          const created = await createFolder({ name: part, scope: mode, group_id: mode === 'group' ? groupId : undefined, parent_folder_id: folderIds.get(parentPath) });
          folderIds.set(path, created.data.folder_id);
        }
        validateAndEnqueueFiles(
          [file],
          (files) => uploadQueue.enqueue(files, folderIds.get(path), dir[0]),
          (suggestion) => toast(t('nameDialog.sanitizeSuggestion', { suggestion })),
          (issueMessage) => toast.error(tv(issueMessage as never))
        );
      }
    } catch (error) {
      toast.error(translateFolderApiError(tf, error, 'errors.default'));
    }
    void refetch();
  };

  // Folder uploads can be large, so they get a confirmation step showing
  // what will be created and how it compares to the free storage.
  const requestUpload = (pending: PendingUpload[]) => {
    if (pending.length === 0) return;
    if (!pending.some((item) => item.dir.length > 0)) {
      void uploadPending(pending);
      return;
    }
    setUploadPreview({ pending, summary: summarizePending(pending), freeBytes: null });
    getStorageUsage(mode, mode === 'group' ? groupId : undefined)
      .then((response) => {
        const { used_bytes, limit_bytes } = response.data;
        if (limit_bytes == null) return;
        setUploadPreview((current) => (current ? { ...current, freeBytes: Math.max(limit_bytes - used_bytes, 0) } : current));
      })
      .catch(() => undefined);
  };

  const handleFolderPicked = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    requestUpload(fromFileList(picked));
  };

  const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files');

  const handlePageDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setIsDraggingFiles(true);
  };

  const handlePageDragOver = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault();
  };

  const handlePageDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDraggingFiles(false);
    }
  };

  const handlePageDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    dragDepth.current = 0;
    setIsDraggingFiles(false);
    // The dropzone inside the upload dialog handles its own drops; its event
    // bubbles here through the React tree, so don't enqueue those twice.
    if (event.defaultPrevented) return;
    event.preventDefault();
    void fromDataTransfer(event.dataTransfer).then(requestUpload);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      const key = event.key.toLowerCase();
      if (key === 'n' && event.shiftKey) {
        event.preventDefault();
        setIsNewFolderOpen(true);
      } else if (key === 'u') {
        event.preventDefault();
        if (event.shiftKey) folderInputRef.current?.click();
        else setIsUploadOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Keyboard shortcuts only trigger actions that already exist (bulk/single delete, rename, open),
  // and only when the action is allowed for every affected entry — same rule as the menus.
  const handleShortcut = (action: ShortcutAction) => {
    const scopeOf = (entry: FsEntry) => (entry.kind === 'file' ? 'file' : 'folder');
    if (action === 'selectAll') {
      selection.selectAll();
      return;
    }
    if (action === 'clear') {
      selection.clear();
      return;
    }
    if (action === 'delete') {
      if (selectedEntries.length === 0 || selectedEntries.some((entry) => isForbidden(scopeOf(entry), 'delete', entry.id))) return;
      if (selectedEntries.length === 1) setDeleteTarget(selectedEntries[0]);
      else setIsBulkDeleteConfirmOpen(true);
      return;
    }
    const [only] = selectedEntries;
    if (selectedEntries.length !== 1 || !only) return;
    if (action === 'rename') {
      if (!isForbidden(scopeOf(only), 'edit', only.id)) setRenameTarget(only);
    } else if (action === 'open') {
      if (only.kind === 'folder') handleOpenFolder(only.id);
      else handleOpenFile(only.id);
    }
  };

  useFilesShortcuts({ entryCount: filteredEntries.length, selectedCount: selectedEntries.length, onAction: handleShortcut });

  const handleCreateFolder = async (name: string) => {
    try {
      await createFolder({ name, scope: mode, group_id: mode === 'group' ? groupId : undefined, parent_folder_id: folderId });
      toast.success(tf('toasts.createSuccess'));
      void refetch();
    } catch (error) {
      toast.error(translateFolderApiError(tf, error, 'errors.default'));
      throw error;
    }
  };

  const getActionItems = (entry: FsEntry) =>
    buildEntryActions(entry, {
      // next-intl's Translator type restricts `key` to known message paths,
      // which is narrower than EntryActionsContext's `(key: string) => string`;
      // this wrapper widens the parameter type back to plain string without
      // touching entryActions.tsx's contract.
      t: (key: string) => t(key as Parameters<typeof t>[0]),
      onOpenFolder: (target) => handleOpenFolder(target.id),
      onPreview: (target) => setPreviewFileId(target.id),
      onDetails: (target) => (target.kind === 'folder' ? setSelectedFolderId(target.id) : setSelectedFileId(target.id)),
      onShare: (target) => setShareTarget(target),
      onDownload: (target) => void handleDownload(target),
      onRename: (target) => setRenameTarget(target),
      onDuplicate: (target) => void copyTo([target], folderId, entries.map(getEntryName)),
      onCopy: (target) => setCopyItems([target]),
      onToggleStar: (target) => void handleToggleStar(target),
      onSelect: selectedIds.has(entry.id) ? undefined : selection.toggle,
      onDelete: (target) => setDeleteTarget(target),
    });

  // Shared by the header "New" dropdown and the background right-click menu.
  const newActions = [
    { key: 'newFolder', icon: FolderPlus, label: t('newMenu.newFolder'), shortcut: 'Shift+N', onSelect: () => setIsNewFolderOpen(true) },
    { key: 'uploadFile', icon: FileUp, label: t('newMenu.uploadFile'), shortcut: 'U', onSelect: () => setIsUploadOpen(true) },
    { key: 'uploadFolder', icon: FolderUp, label: t('newMenu.uploadFolder'), shortcut: 'Shift+U', onSelect: () => folderInputRef.current?.click() },
  ];

  const title = mode === 'group' ? t('groupPage.title') : t('page.title');

  return (
    <DndContext sensors={dndSensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
    <section className="space-y-4" onDragEnter={handlePageDragEnter} onDragOver={handlePageDragOver} onDragLeave={handlePageDragLeave} onDrop={handlePageDrop}>
      {isDraggingFiles && (
        <div className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center bg-black/40 p-6">
          <div className="flex items-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--accent)] bg-[var(--bg-elevated)] px-8 py-10 text-[var(--text-primary)]">
            <FileUp size={20} strokeWidth={1.75} />
            {t('newMenu.dropHint')}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h1>
          <FilesBreadcrumb folderId={folderId} basePath={basePath} />
        </div>
        {/* On phones these two get a line of their own, below the title and "New". */}
        {mode === 'group' && (
          <div className="flex flex-wrap gap-2 max-sm:order-last max-sm:w-full">
            <Button type="button" variant="secondary" className="max-sm:flex-auto" onClick={() => router.push(`/${locale}${basePath}/shared`)}>
              <Users size={16} strokeWidth={1.75} className="mr-1.5" />
              {t('sharedWithMe.groupTitle')}
            </Button>
            <Button type="button" variant="secondary" className="max-sm:flex-auto" onClick={() => router.push(`/${locale}${basePath}/starred`)}>
              <Star size={16} strokeWidth={1.75} className="mr-1.5" />
              {t('subnav.starred')}
            </Button>
          </div>
        )}
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // webkitdirectory isn't in React's typings; it makes the picker select a whole folder.
          {...({ webkitdirectory: '' } as Record<string, string>)}
          onChange={handleFolderPicked}
          className="hidden"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="primary">
              <Plus size={16} strokeWidth={1.75} className="mr-1.5" />
              {t('newMenu.trigger')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {newActions.map(({ key, icon: Icon, label, shortcut, onSelect }) => (
              <DropdownMenuItem key={key} onSelect={onSelect}>
                <Icon size={16} strokeWidth={1.75} />
                {label}
                <span className="ml-auto pl-6 text-xs text-[var(--text-tertiary)]">{shortcut}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="max-w-xs">
        <StorageUsageBar scope={mode} groupId={groupId} refreshKey={storageRefreshKey} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-sm">
          <Search size={15} strokeWidth={1.75} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <Input type="text" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('toolbar.searchPlaceholder')} className="pl-8" />
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={category} onValueChange={(value) => setCategory(value as CategoryFilter)} className="min-w-0 max-sm:flex-1">
            <TabsList className="max-sm:w-full max-sm:gap-0.5">
              {CATEGORY_TABS.map(([value, label]) => (
                <TabsTrigger key={value} value={value} className="max-sm:flex-auto max-sm:px-1 max-sm:text-[13px]">
                  {t(`toolbar.filters.${label}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {!isMobile && (
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] p-1">
              <button type="button" aria-label={t('toolbar.view.list')} onClick={() => setView('list')} className={`inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] ${effectiveView === 'list' ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'}`}>
                <List size={15} strokeWidth={1.75} />
              </button>
              <button type="button" aria-label={t('toolbar.view.grid')} onClick={() => setView('grid')} className={`inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] ${effectiveView === 'grid' ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'}`}>
                <LayoutGrid size={15} strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </div>

      <UploadDialog
        open={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        enqueue={uploadQueue.enqueue}
        items={uploadQueue.items}
        onRetry={uploadQueue.retry}
        onRemove={uploadQueue.removeSettled}
      />
      <NameDialog open={isNewFolderOpen} title={tf('newFolder.title')} label={tf('newFolder.label')} submitLabel={tf('newFolder.submit')} onSubmit={handleCreateFolder} onClose={() => setIsNewFolderOpen(false)} />
      <NameDialog
        open={renameTarget !== null}
        title={renameTarget?.kind === 'file' ? t('rename.fileTitle') : tf('rename.title')}
        label={renameTarget?.kind === 'file' ? t('rename.label') : tf('rename.label')}
        initialValue={renameTarget ? (renameTarget.kind === 'file' ? renameTarget.original_name : renameTarget.name) : ''}
        submitLabel={t('rename.submit')}
        onSubmit={handleRenameSubmit}
        onClose={() => setRenameTarget(null)}
      />

      {/* Right-clicking empty space in the listing opens this menu; entries have
          their own context menus, which preventDefault so this one stays closed. */}
      <ContextMenu>
        <ContextMenuTrigger asChild disabled={isTouch}>
          {/* While something is selected, there is room below the list for the bar that floats over it. */}
          <div className={cn('min-h-[50vh] space-y-4', selectedIds.size > 0 && 'pb-20')} {...selection.handlers}>
            {isInitialLoading ? (
              <div className="space-y-2">
                <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
                <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
                <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
              </div>
            ) : effectiveView === 'grid' ? (
              <FileGrid
                entries={filteredEntries}
                scope={listScope}
                busyKeys={busyKeys}
                selectedIds={selectedIds}
                onToggleSelect={selection.toggle}
                onOpenFile={handleOpenFile}
                onOpenFolder={handleOpenFolder}
                onToggleStar={handleToggleStar}
                getActionItems={getActionItems}
              />
            ) : (
              <FileTable
                groupsByFileId={mode === 'private' ? groupsByFileId : undefined}
                entries={filteredEntries}
                scope={listScope}
                busyKeys={busyKeys}
                selectedIds={selectedIds}
                onToggleSelect={selection.toggle}
                onOpenFile={handleOpenFile}
                onOpenFolder={handleOpenFolder}
                onToggleStar={handleToggleStar}
                getActionItems={getActionItems}
              />
            )}

            {hasMore && (
              <div className="flex justify-center">
                <Button type="button" variant="secondary" loading={isLoadingMore} onClick={loadMore}>
                  {t('table.loadMore')}
                </Button>
              </div>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {newActions.map(({ key, icon: Icon, label, shortcut, onSelect }) => (
            <ContextMenuItem key={key} onSelect={onSelect}>
              <Icon size={16} strokeWidth={1.75} />
              {label}
              <span className="ml-auto pl-6 text-xs text-[var(--text-tertiary)]">{shortcut}</span>
            </ContextMenuItem>
          ))}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => void refreshFilesAndStorage()}>
            <RefreshCw size={16} strokeWidth={1.75} />
            {t('newMenu.refresh')}
          </ContextMenuItem>
          {filteredEntries.length > 0 && (
            <ContextMenuItem onSelect={selection.selectAll}>
              <ListChecks size={16} strokeWidth={1.75} />
              {t('newMenu.selectAll')}
            </ContextMenuItem>
          )}
          {selectedIds.size > 0 && (
            <ContextMenuItem onSelect={selection.clear}>
              <X size={16} strokeWidth={1.75} />
              {t('bulk.clear')}
            </ContextMenuItem>
          )}
          {!isMobile && (
            <ContextMenuItem onSelect={() => setView(effectiveView === 'list' ? 'grid' : 'list')}>
              {effectiveView === 'list' ? <LayoutGrid size={16} strokeWidth={1.75} /> : <List size={16} strokeWidth={1.75} />}
              {effectiveView === 'list' ? t('toolbar.view.grid') : t('toolbar.view.list')}
            </ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>

      <FileDetailSheet
        fileId={selectedFileId}
        onClose={() => setSelectedFileId(null)}
        onDeleted={() => { setSelectedFileId(null); void refreshFilesAndStorage(); }}
        onChanged={refetch}
        onPreview={setPreviewFileId}
      />
      <FolderDetailSheet
        folderId={selectedFolderId}
        onClose={() => setSelectedFolderId(null)}
        onDeleted={() => { setSelectedFolderId(null); void refreshFilesAndStorage(); }}
        onChanged={refetch}
      />
      <PreviewModal
        files={fileEntries}
        currentFileId={previewFileId}
        onNavigate={setPreviewFileId}
        onClose={() => setPreviewFileId(null)}
        onOpenDetails={(fileId) => { setPreviewFileId(null); setSelectedFileId(fileId); }}
      />

      {shownShareTarget && (
        <ShareModal
          open={shareTarget !== null}
          kind={shownShareTarget.kind}
          entityId={shownShareTarget.id}
          isOwner={shownShareTarget.is_owner}
          onClose={() => setShareTarget(null)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget?.kind === 'folder' ? tf('confirmDelete.title') : t('detail.confirmDelete.title')}
        message={deleteTarget?.kind === 'folder' ? tf('confirmDelete.message') : t('detail.confirmDelete.message')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
      />
      <ConfirmDialog
        open={uploadPreview !== null}
        title={t('newMenu.previewTitle')}
        message={
          uploadPreview
            ? t('newMenu.previewMessage', { files: uploadPreview.summary.fileCount, folders: uploadPreview.summary.folderCount, size: formatFileSize(uploadPreview.summary.totalBytes) }) +
              (uploadPreview.freeBytes === null
                ? ''
                : t(uploadPreview.summary.totalBytes > uploadPreview.freeBytes ? 'newMenu.previewOverQuota' : 'newMenu.previewQuota', { free: formatFileSize(uploadPreview.freeBytes) }))
            : ''
        }
        confirmLabel={t('newMenu.previewConfirm')}
        onCancel={() => setUploadPreview(null)}
        onConfirm={() => {
          const pending = uploadPreview?.pending;
          setUploadPreview(null);
          if (pending) void uploadPending(pending);
        }}
      />
      <UploadProgressPanel items={uploadQueue.items} onRetry={uploadQueue.retry} onRemove={uploadQueue.removeSettled} />

      <BulkActionBar
        count={selectedIds.size}
        shareableCount={selectedFileEntries.every((entry) => entry.can_share) ? selectedFileEntries.length : 0}
        onDownloadAll={() => void handleBulkDownload()}
        onDeleteAll={() => setIsBulkDeleteConfirmOpen(true)}
        onShareAll={() => setIsBulkShareOpen(true)}
        onMoveAll={() => setIsBulkMoveOpen(true)}
        onCopyAll={() => setCopyItems(selectedEntries)}
        tooManyForCopy={tooManyToCopy(selectedEntries)}
        onClear={selection.clear}
        isBusy={isBulkBusy}
      />
      <MoveToFolderDialog
        open={isBulkMoveOpen}
        title={t('bulk.move')}
        scope={mode}
        groupId={groupId}
        confirmLabel={tf('moveDialog.confirm')}
        excludedFolders={foldersOf(selectedEntries)}
        onSelect={handleBulkMove}
        onClose={() => setIsBulkMoveOpen(false)}
      />
      <MoveToFolderDialog
        open={copyItems !== null}
        title={t('copy.action')}
        scope={mode}
        groupId={groupId}
        confirmLabel={t('copy.confirm')}
        excludedFolders={foldersOf(shownCopyItems ?? [])}
        onSelect={async (targetFolderId, names) => {
          if (!copyItems) return;
          selection.clear();
          void copyTo(copyItems, targetFolderId, names);
        }}
        onClose={() => setCopyItems(null)}
      />
      <BulkShareDialog
        open={isBulkShareOpen}
        fileIds={selectedFileEntries.map((entry) => entry.id)}
        onClose={() => setIsBulkShareOpen(false)}
        onShared={selection.clear}
      />
      <ConfirmDialog
        open={isBulkDeleteConfirmOpen}
        title={t('bulk.confirmDeleteTitle')}
        message={t('bulk.confirmDeleteMessage', { count: selectedIds.size })}
        onCancel={() => setIsBulkDeleteConfirmOpen(false)}
        onConfirm={() => void handleBulkDeleteConfirm()}
      />
    </section>
    <DragOverlay dropAnimation={wasDroppedIntoFolder ? DROP_INTO_FOLDER : undefined}>
      {activeDragEntry && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] shadow-lg">
          {activeDragEntry.kind === 'folder' ? (
            <Folder size={16} strokeWidth={1.75} className="text-[var(--text-tertiary)]" />
          ) : (
            <File size={16} strokeWidth={1.75} className="text-[var(--text-tertiary)]" />
          )}
          <span className="max-w-[16rem] truncate">{getEntryName(activeDragEntry)}</span>
        </div>
      )}
    </DragOverlay>
    </DndContext>
  );
}
