import { CircleCheck, Copy, CopyPlus, Download, Eye, FileText, FolderOpen, Pencil, ScanSearch, Share2, Star, Trash2 } from 'lucide-react';
import type { ActionMenuItem } from './EntryActionsMenu';
import type { FileEntry, FsEntry } from './entryTypes';
import { isForbidden } from '@/lib/permissions/filesGuard';
import { useSearchStore } from '@/lib/store/searchStore';

export function isPreviewable(entry: FsEntry): boolean {
  return entry.kind === 'file' && Boolean(entry.mime_type?.startsWith('image/'));
}

/** Lists in the search window what is similar to the file. Folders cannot be searched for. */
export function similarFilesAction(entry: FileEntry, label: string): ActionMenuItem {
  return {
    key: 'similar',
    label,
    icon: <ScanSearch size={16} strokeWidth={1.75} />,
    onSelect: () => useSearchStore.getState().openSimilar({ type: 'file', id: entry.id, title: entry.original_name }),
  };
}

/** Nothing for who may not share the entry. Being its owner is not needed for that. */
export function shareAction(entry: FsEntry, label: string, onShare: (entry: FsEntry) => void): ActionMenuItem[] {
  if (!entry.can_share) return [];
  return [{ key: 'share', label, icon: <Share2 size={16} strokeWidth={1.75} />, onSelect: () => onShare(entry) }];
}

export interface EntryActionsContext {
  /** Translation function scoped to the 'files' namespace (useTranslations('files') return value is a valid supertype). */
  t: (key: string) => string;
  onOpenFolder: (entry: FsEntry) => void;
  onPreview: (entry: FsEntry) => void;
  onDetails: (entry: FsEntry) => void;
  onShare: (entry: FsEntry) => void;
  onDownload: (entry: FsEntry) => void;
  onRename: (entry: FsEntry) => void;
  /** Makes a copy next to the original. */
  onDuplicate: (entry: FsEntry) => void;
  /** Asks for a folder to copy to. */
  onCopy: (entry: FsEntry) => void;
  onToggleStar: (entry: FsEntry) => void;
  /** Left out where entries cannot be selected, or for one that already is. */
  onSelect?: (entry: FsEntry) => void;
  onDelete: (entry: FsEntry) => void;
}

export function buildEntryActions(entry: FsEntry, ctx: EntryActionsContext): ActionMenuItem[] {
  const scope = entry.kind === 'file' ? 'file' : 'folder';
  const items: ActionMenuItem[] = [];

  if (entry.kind === 'folder') {
    items.push({
      key: 'open',
      label: ctx.t('table.open'),
      icon: <FolderOpen size={16} strokeWidth={1.75} />,
      onSelect: () => ctx.onOpenFolder(entry),
    });
  }

  if (entry.kind === 'file' && isPreviewable(entry)) {
    items.push({
      key: 'preview',
      label: ctx.t('table.preview'),
      icon: <Eye size={16} strokeWidth={1.75} />,
      onSelect: () => ctx.onPreview(entry),
    });
  }

  items.push({
    key: 'details',
    label: ctx.t('preview.details'),
    icon: <FileText size={16} strokeWidth={1.75} />,
    onSelect: () => ctx.onDetails(entry),
  });

  if (entry.kind === 'file') {
    items.push({
      key: 'download',
      label: ctx.t('detail.download'),
      icon: <Download size={16} strokeWidth={1.75} />,
      onSelect: () => ctx.onDownload(entry),
      hidden: isForbidden(scope, 'download', entry.id),
    });
  }

  items.push(...shareAction(entry, ctx.t('share.modalTitle'), ctx.onShare));

  items.push({
    key: 'rename',
    label: ctx.t('table.rename'),
    icon: <Pencil size={16} strokeWidth={1.75} />,
    onSelect: () => ctx.onRename(entry),
    hidden: isForbidden(scope, 'edit', entry.id),
  });

  items.push(
    {
      key: 'duplicate',
      label: ctx.t('copy.duplicate'),
      icon: <CopyPlus size={16} strokeWidth={1.75} />,
      onSelect: () => ctx.onDuplicate(entry),
      hidden: isForbidden(scope, 'download', entry.id),
    },
    {
      key: 'copy',
      label: ctx.t('copy.action'),
      icon: <Copy size={16} strokeWidth={1.75} />,
      onSelect: () => ctx.onCopy(entry),
      hidden: isForbidden(scope, 'download', entry.id),
    }
  );

  items.push({
    key: 'star',
    label: entry.is_starred ? ctx.t('table.unstar') : ctx.t('table.star'),
    icon: <Star size={16} strokeWidth={1.75} />,
    onSelect: () => ctx.onToggleStar(entry),
  });

  if (entry.kind === 'file') items.push(similarFilesAction(entry, ctx.t('table.findSimilar')));

  const { onSelect } = ctx;
  if (onSelect) {
    items.push({
      key: 'select',
      label: ctx.t('table.selectRow'),
      icon: <CircleCheck size={16} strokeWidth={1.75} />,
      onSelect: () => onSelect(entry),
    });
  }

  items.push({
    key: 'delete',
    label: ctx.t('detail.delete'),
    icon: <Trash2 size={16} strokeWidth={1.75} />,
    variant: 'danger',
    onSelect: () => ctx.onDelete(entry),
    hidden: isForbidden(scope, 'delete', entry.id),
  });

  return items;
}
