import type { ReactNode } from 'react';
import type { FileListItem } from '@/lib/api/files';
import type { FolderListEntry } from '@/lib/api/folders';
import type { ActionMenuItem } from './EntryActionsMenu';

export type FileEntry = { kind: 'file' } & FileListItem;
export type FolderEntry = { kind: 'folder' } & FolderListEntry;
export type FsEntry = FileEntry | FolderEntry;

export const toFileEntries = (items: FileListItem[]): FileEntry[] => items.map((item) => ({ kind: 'file', ...item }));
export const toFolderEntries = (items: FolderListEntry[]): FolderEntry[] =>
  items.map((item) => ({ kind: 'folder', ...item }));

export function getEntryName(entry: FsEntry): string {
  return entry.kind === 'file' ? entry.original_name : entry.name;
}

/** ISO date string to display: uploaded_at for files, created_at for folders. */
export function getEntryDateIso(entry: FsEntry): string | null {
  return entry.kind === 'file' ? entry.uploaded_at : entry.created_at;
}

/** Tells an entry apart from the others in every response. Its `id` cannot: it is encrypted afresh each time. */
export function entryKey(entry: FsEntry): string {
  const size = entry.kind === 'file' ? entry.size_bytes : '';
  return `${entry.kind}|${getEntryDateIso(entry) || entry.id}|${size}`;
}

export interface EntryListProps {
  entries: FsEntry[];
  /** What decides which entries are listed: filters, search, how much is loaded (see `ListMotion`). */
  scope?: string;
  /** The entries an action is running on, by `entryKey`. */
  busyKeys?: ReadonlySet<string>;
  /** Whether these entries are about to be replaced, e.g. by the results of another filter. */
  isReloading?: boolean;
  /** Shown in place of the whole list when it is empty. */
  whenEmpty?: ReactNode;
  /** While there are any, the list shows a checkbox on each entry. */
  selectedIds: Set<string>;
  onToggleSelect: (entry: FsEntry) => void;
  onOpenFile: (fileId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onToggleStar: (entry: FsEntry) => void;
  /** Builds the action list for an entry — consumed by the kebab menu, the right-click context menu, and the mobile long-press sheet alike. */
  getActionItems: (entry: FsEntry) => ActionMenuItem[];
  /**
   * Whether entries can be selected (see `useEntrySelection`). Defaults to `true`, for FilesFeed. Callers with no
   * selection of their own (StarredView, SharedWithMeView) pass `false`: there, holding a row on a phone opens its
   * actions instead of selecting it.
   */
  selectable?: boolean;
  /**
   * Whether to render the star toggle button at all. Defaults to `true`.
   * Callers whose `onToggleStar` is a genuine no-op (SharedWithMeView) pass
   * `false`; callers with a real, working star handler (StarredView) leave
   * this at the default.
   */
  starrable?: boolean;
  /**
   * Group names per file id. When provided, FileTable shows a "Groups" column
   * (global/private view); an id missing from the map is still loading.
   */
  groupsByFileId?: Record<string, string[]>;
}
