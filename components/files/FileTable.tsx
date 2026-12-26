'use client';

import { cloneElement, useState, type MouseEvent, type ReactElement } from 'react';
import { useTranslations } from 'next-intl';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import clsx from 'clsx';
import { Folder, Star, Users } from 'lucide-react';
import DataTable, { type Column } from '@/components/ui/DataTable';
import PopOnChange from '@/components/ui/PopOnChange';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem } from '@/components/ui/ContextMenu';
import EntryActionsMenu, { type ActionMenuItem } from './EntryActionsMenu';
import EntryCheckbox from './EntryCheckbox';
import FileTypeIcon from './FileTypeIcon';
import ThumbnailImage from './ThumbnailImage';
import { useLongPress } from './useLongPress';
import { type EntryListProps, type FsEntry, entryKey, getEntryDateIso, getEntryName } from './entryTypes';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTouchInput } from '@/hooks/useTouchInput';
import { formatFileSize, formatMimeType, formatUploadedAt } from '@/lib/utils/formatFiles';

export default function FileTable({
  entries,
  scope,
  busyKeys,
  isReloading,
  whenEmpty,
  selectedIds,
  onToggleSelect,
  onOpenFile,
  onOpenFolder,
  onToggleStar,
  getActionItems,
  selectable = true,
  starrable = true,
  groupsByFileId,
}: EntryListProps) {
  const t = useTranslations('files');
  const [longPressId, setLongPressId] = useState<string | null>(null);
  const isTouch = useTouchInput();
  const isPhone = useMediaQuery('(max-width: 767px)');
  const isSelecting = selectable && selectedIds.size > 0;
  const typeOf = (row: FsEntry) => (row.kind === 'folder' ? t('table.folderType') : formatMimeType(row.mime_type));
  // Phones have room for the name only, and the groups' column takes the place of these two up to 1280px. What the
  // hidden columns say is then under the name.
  const typeAndSizeClass = clsx('whitespace-nowrap', groupsByFileId ? 'max-xl:hidden' : 'max-md:hidden');

  const columns: Column<FsEntry>[] = [
    ...(isSelecting ? [{
      key: 'select',
      label: '',
      className: 'pr-0',
      render: (_value: unknown, row: FsEntry) => (
        <EntryCheckbox entry={row} isSelected={selectedIds.has(row.id)} onToggle={onToggleSelect} className="flex" />
      ),
    }] : []),
    {
      key: 'name',
      label: t('table.name'),
      // Takes all leftover width so the other columns stay compact on the right. `max-w-0` lets a long name be cut
      // short; otherwise it would push them out of sight.
      className: 'w-full max-w-0 max-md:pl-3 max-md:pr-0 md:min-w-[12rem]',
      render: (_value, row) => (
        <button
          type="button"
          data-entry-open
          onClick={() => (row.kind === 'folder' ? onOpenFolder(row.id) : onOpenFile(row.id))}
          className="group/open flex max-w-full items-center gap-2 text-left max-md:w-full"
        >
          {row.kind === 'folder' ? (
            <Folder size={18} strokeWidth={1.5} className="shrink-0 text-[var(--text-tertiary)]" />
          ) : row.mime_type?.startsWith('image/') ? (
            <span className="pointer-events-none h-7 w-7 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]">
              <ThumbnailImage fileId={row.id} contentKey={entryKey(row)} mimeType={row.mime_type} alt={row.original_name} className="h-full w-full object-cover" />
            </span>
          ) : (
            <FileTypeIcon mimeType={row.mime_type} size={18} className="shrink-0 text-[var(--text-tertiary)]" />
          )}
          <span className="min-w-0">
            <span
              className="font-medium text-[var(--text-primary)] group-hover/open:underline max-md:line-clamp-2 max-md:[overflow-wrap:anywhere] md:block md:truncate"
              title={getEntryName(row)}
            >
              {getEntryName(row)}
            </span>
            <FoldedColumns row={row} type={typeOf(row)} groupNames={groupsByFileId?.[row.id]} hasGroupsColumn={groupsByFileId !== undefined} />
          </span>
        </button>
      ),
    },
    {
      key: 'type',
      label: t('table.type'),
      className: typeAndSizeClass,
      render: (_value, row) => typeOf(row),
    },
    {
      key: 'size',
      label: t('table.size'),
      className: typeAndSizeClass,
      render: (_value, row) => (row.kind === 'folder' ? '-' : formatFileSize(row.size_bytes)),
    },
    ...(groupsByFileId ? [{
      key: 'groups',
      label: t('table.groups'),
      className: 'max-w-[16rem] max-xl:max-w-[12rem] max-md:hidden',
      render: (_value: unknown, row: FsEntry) => {
        if (row.kind === 'folder') return '-';
        const names = groupsByFileId[row.id];
        if (!names) return <span className="inline-block h-3 w-16 animate-pulse rounded bg-[var(--bg-elevated)]" />;
        return names.length === 0
          ? <span className="text-[var(--text-tertiary)]">-</span>
          : <span className="block truncate" title={names.join(', ')}>{names.join(', ')}</span>;
      },
    }] : []),
    {
      key: 'date',
      label: t('table.uploadedAt'),
      className: 'whitespace-nowrap max-md:hidden',
      render: (_value, row) => {
        const iso = getEntryDateIso(row);
        return iso ? formatUploadedAt(iso) : '-';
      },
    },
    ...(starrable ? [{
      key: 'star',
      label: '',
      className: 'max-md:px-0',
      render: (_value: unknown, row: FsEntry) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleStar(row);
          }}
          aria-label={row.is_starred ? t('table.unstar') : t('table.star')}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-1 hover:bg-[var(--bg-hover)] sm:min-h-0 sm:min-w-0"
        >
          <PopOnChange value={row.is_starred}>
            <Star
              size={16}
              strokeWidth={1.75}
              className={row.is_starred ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-tertiary)]'}
            />
          </PopOnChange>
        </button>
      ),
    }] : []),
  ];

  return (
    <DataTable
      columns={columns}
      rows={entries}
      rowKey={entryKey}
      scope={scope}
      isRowBusy={busyKeys && ((row) => busyKeys.has(entryKey(row)))}
      isReloading={isReloading}
      whenEmpty={whenEmpty}
      emptyState={<span className="text-sm text-[var(--text-tertiary)]">{t('table.emptyText')}</span>}
      actionsLabel={t('table.actions')}
      rowActions={(row) => (
        <EntryActionsMenu
          items={getActionItems(row)}
          triggerLabel={t('table.actions')}
          sheetTitle={t('table.actions')}
          orientation="horizontal"
          open={longPressId === row.id}
          onOpenChange={(open) => setLongPressId(open ? row.id : null)}
        />
      )}
      rowWrapper={(row, tr) => (
        <FileTableRow
          row={row}
          tr={tr}
          selected={selectedIds.has(row.id)}
          getActionItems={getActionItems}
          selectable={selectable}
          isSelecting={isSelecting}
          onLongPress={() => setLongPressId(row.id)}
          // Holding a finger on the row selects it or, on phones, opens its sheet. The menu must not open as well.
          hasContextMenu={!(isTouch && (selectable || isPhone))}
        />
      )}
    />
  );
}

/** What the columns that the window has no room for would say (see their `className`s). */
function FoldedColumns({ row, type, groupNames, hasGroupsColumn }: { row: FsEntry; type: string; groupNames?: string[]; hasGroupsColumn: boolean }) {
  const t = useTranslations('files');
  const dateIso = getEntryDateIso(row);
  return (
    <span className={clsx('flex flex-wrap gap-x-3 text-xs text-[var(--text-tertiary)]', hasGroupsColumn ? 'xl:hidden' : 'md:hidden')}>
      <span>{row.kind === 'folder' ? type : `${type} · ${formatFileSize(row.size_bytes)}`}</span>
      {dateIso && <span className="md:hidden">{formatUploadedAt(dateIso)}</span>}
      {groupNames && groupNames.length > 0 && (
        <span className="flex min-w-0 items-center gap-1 md:hidden">
          <Users aria-hidden size={12} strokeWidth={1.75} className="shrink-0" />
          <span className="sr-only">{t('table.groups')}:</span>
          <span className="truncate">{groupNames.join(', ')}</span>
        </span>
      )}
    </span>
  );
}

function FileTableRow({
  row,
  tr,
  selected,
  getActionItems,
  selectable,
  isSelecting,
  onLongPress,
  hasContextMenu,
}: {
  row: FsEntry;
  tr: ReactElement<Record<string, unknown>>;
  selected: boolean;
  getActionItems: (entry: FsEntry) => ActionMenuItem[];
  selectable: boolean;
  isSelecting: boolean;
  onLongPress: () => void;
  hasContextMenu: boolean;
}) {
  const longPress = useLongPress(onLongPress);
  const items = getActionItems(row);
  const draggable = useDraggable({ id: `entry-drag:${row.id}`, data: { entry: row } });
  const droppable = useDroppable({ id: `folder-drop:${row.id}`, data: { folderId: row.id }, disabled: row.kind !== 'folder' });
  const trProps = tr.props as { className?: string };

  const draggableTr = cloneElement(tr, {
    ...(!selectable && longPress),
    onContextMenu: hasContextMenu ? undefined : (event: MouseEvent) => event.preventDefault(),
    'data-entry-id': row.id,
    'data-selected': selected || undefined,
    ...draggable.listeners,
    ...draggable.attributes,
    ref: (node: HTMLTableRowElement | null) => {
      draggable.setNodeRef(node);
      droppable.setNodeRef(node);
    },
    className: clsx(
      trProps.className,
      selectable && 'select-none [-webkit-user-select:none]',
      isSelecting && 'cursor-pointer',
      selected && 'bg-[var(--bg-active)]',
      draggable.isDragging && 'opacity-40',
      droppable.isOver && row.kind === 'folder' && 'bg-[var(--bg-active)] ring-2 ring-inset ring-[var(--accent)]'
    ),
  });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={!hasContextMenu}>{draggableTr}</ContextMenuTrigger>
      <ContextMenuContent>
        {items
          .filter((item) => !item.hidden)
          .map((item) => (
            <ContextMenuItem key={item.key} disabled={item.disabled} variant={item.variant === 'danger' ? 'danger' : 'default'} onSelect={item.onSelect}>
              {item.icon}
              {item.label}
            </ContextMenuItem>
          ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}
