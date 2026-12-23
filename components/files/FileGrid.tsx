'use client';

import { Folder, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem } from '@/components/ui/ContextMenu';
import ListMotion from '@/components/ui/ListMotion';
import PopOnChange from '@/components/ui/PopOnChange';
import EntryActionsMenu from './EntryActionsMenu';
import EntryCheckbox from './EntryCheckbox';
import ThumbnailImage from './ThumbnailImage';
import FileTypeIcon from './FileTypeIcon';
import { type EntryListProps, type FsEntry, entryKey, getEntryDateIso, getEntryName } from './entryTypes';
import { useTouchInput } from '@/hooks/useTouchInput';
import { cn } from '@/lib/utils/cn';
import { formatFileSize, formatMimeType, formatUploadedAt } from '@/lib/utils/formatFiles';
import { stableKeys } from '@/lib/utils/stableKeys';

export default function FileGrid({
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
}: EntryListProps) {
  const t = useTranslations('files');
  const isTouch = useTouchInput();

  const keys = stableKeys(entries, entryKey);
  const empty = whenEmpty ?? (
    <div className="motion-fade-in flex items-center justify-center rounded-[var(--radius-lg)] border-[0.5px] border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-10">
      <span className="text-sm text-[var(--text-tertiary)]">{t('table.emptyText')}</span>
    </div>
  );

  return (
    <ListMotion ids={keys} scope={scope} whenEmpty={empty} aria-busy={isReloading} className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {entries.map((entry, index) => (
        <FileGridCard
          key={keys[index]}
          motionId={keys[index]}
          entry={entry}
          isBusy={busyKeys?.has(entryKey(entry)) ?? false}
          isSelected={selectedIds.has(entry.id)}
          onToggleSelect={onToggleSelect}
          onOpenFile={onOpenFile}
          onOpenFolder={onOpenFolder}
          onToggleStar={onToggleStar}
          getActionItems={getActionItems}
          selectable={selectable}
          isSelecting={selectable && selectedIds.size > 0}
          isTouch={isTouch}
          starrable={starrable}
        />
      ))}
    </ListMotion>
  );
}

interface FileGridCardProps {
  motionId: string;
  entry: FsEntry;
  isBusy: boolean;
  isSelected: boolean;
  onToggleSelect: EntryListProps['onToggleSelect'];
  onOpenFile: EntryListProps['onOpenFile'];
  onOpenFolder: EntryListProps['onOpenFolder'];
  onToggleStar: EntryListProps['onToggleStar'];
  getActionItems: EntryListProps['getActionItems'];
  selectable: boolean;
  /** Something in the list is selected. */
  isSelecting: boolean;
  isTouch: boolean;
  starrable: boolean;
}

function FileGridCard({
  motionId,
  entry,
  isBusy,
  isSelected,
  onToggleSelect,
  onOpenFile,
  onOpenFolder,
  onToggleStar,
  getActionItems,
  selectable,
  isSelecting,
  isTouch,
  starrable,
}: FileGridCardProps) {
  const t = useTranslations('files');
  const dateIso = getEntryDateIso(entry);
  const items = getActionItems(entry);
  const draggable = useDraggable({ id: `entry-drag:${entry.id}`, data: { entry } });
  const droppable = useDroppable({ id: `folder-drop:${entry.id}`, data: { folderId: entry.id }, disabled: entry.kind !== 'folder' });
  const setRefs = (node: HTMLDivElement | null) => {
    draggable.setNodeRef(node);
    droppable.setNodeRef(node);
  };

  return (
    <ContextMenu>
      {/* Holding a finger on the card selects it, so that must not open the menu as well. */}
      <ContextMenuTrigger asChild disabled={isTouch}>
        <div
          ref={setRefs}
          data-entry-id={entry.id}
          data-motion-id={motionId}
          data-busy={isBusy || undefined}
          onClick={() => (entry.kind === 'folder' ? onOpenFolder(entry.id) : onOpenFile(entry.id))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              entry.kind === 'folder' ? onOpenFolder(entry.id) : onOpenFile(entry.id);
            }
          }}
          {...draggable.listeners}
          {...draggable.attributes}
          className={cn(
            'group relative flex cursor-pointer flex-col items-start gap-2 rounded-[var(--radius-lg)] border-[0.5px] border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition-colors hover:bg-[var(--bg-hover)]',
            selectable && 'select-none [-webkit-user-select:none]',
            isSelected && 'border-[var(--accent)] bg-[var(--bg-active)] hover:bg-[var(--bg-active)]',
            draggable.isDragging && 'opacity-40',
            droppable.isOver && entry.kind === 'folder' && 'bg-[var(--bg-active)] ring-2 ring-inset ring-[var(--accent)]'
          )}
        >
          {isSelecting && <EntryCheckbox entry={entry} isSelected={isSelected} onToggle={onToggleSelect} className="absolute right-3 top-3" />}
          {starrable && !isSelecting && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleStar(entry);
              }}
              onKeyDown={(event) => event.stopPropagation()}
              aria-label={entry.is_starred ? t('table.unstar') : t('table.star')}
              className="absolute right-2 top-2 z-10 flex min-h-11 min-w-11 items-start justify-end rounded p-1 hover:bg-[var(--bg-active)]"
            >
              <PopOnChange value={entry.is_starred}>
                <Star
                  size={14}
                  strokeWidth={1.75}
                  className={entry.is_starred ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-tertiary)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100'}
                />
              </PopOnChange>
            </button>
          )}

          {/* Below 1280px the cards are too narrow for a name beside the icon: it goes under it, in two lines if needed. */}
          <div className="flex w-full gap-3 max-xl:flex-col max-xl:gap-2 xl:items-center xl:pr-11">
            {/* Presses go through the picture to the card: iPhones would offer to save a picture that is held. */}
            <div className="pointer-events-none flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]">
              {entry.kind === 'folder' ? (
                <Folder size={20} strokeWidth={1.5} className="text-[var(--text-tertiary)]" />
              ) : entry.mime_type?.startsWith('image/') ? (
                <ThumbnailImage fileId={entry.id} contentKey={entryKey(entry)} mimeType={entry.mime_type} alt={entry.original_name} />
              ) : (
                <FileTypeIcon mimeType={entry.mime_type} size={20} />
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 xl:flex-1">
              <span
                className="w-full text-sm font-medium text-[var(--text-primary)] max-xl:line-clamp-2 max-xl:[overflow-wrap:anywhere] xl:truncate"
                title={getEntryName(entry)}
              >
                {getEntryName(entry)}
              </span>
              <span className="truncate text-xs text-[var(--text-tertiary)] max-xl:pr-8">
                {entry.kind === 'folder' ? t('table.folderType') : `${formatMimeType(entry.mime_type)} · ${formatFileSize(entry.size_bytes)}`}
              </span>
            </div>
          </div>
          {/* At the bottom, next to the menu button, however many lines the names of the cards around take. */}
          {dateIso && <span className="text-xs text-[var(--text-tertiary)] max-xl:mt-auto max-xl:pr-8">{formatUploadedAt(dateIso)}</span>}

          <div
            className={cn('absolute bottom-2 right-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100', isSelecting && 'hidden')}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <EntryActionsMenu
              items={items}
              triggerLabel={t('table.actions')}
              sheetTitle={t('table.actions')}
            />
          </div>
        </div>
      </ContextMenuTrigger>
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
