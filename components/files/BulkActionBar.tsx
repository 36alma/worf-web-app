'use client';

import { useTranslations } from 'next-intl';
import { Copy, Download, FolderInput, Trash2, Users, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useLingering } from '@/hooks/useLingering';
import { MAX_COPIES_AT_ONCE } from './copyEntries';

const MAX_BULK_SHARE_COUNT = 100;

export interface BulkActionBarProps {
  count: number;
  /** How many files are selected (folders are not shared in bulk), or 0 when the caller may not share all of those. Without any there is no share button. */
  shareableCount: number;
  onDownloadAll: () => void;
  onDeleteAll: () => void;
  onShareAll: () => void;
  /** Unlike share/download, bulk move applies to both files AND folders in the selection — no count cap. */
  onMoveAll: () => void;
  onCopyAll: () => void;
  /** More is selected than the server would copy in one go. */
  tooManyForCopy: boolean;
  onClear: () => void;
  isBusy?: boolean;
}

export default function BulkActionBar(props: BulkActionBarProps) {
  const t = useTranslations('files');
  const isOpen = props.count > 0;
  // While the bar slides out it still says how many were selected.
  const shown = useLingering(isOpen && props);
  if (!shown) return null;

  const { count, shareableCount, onDownloadAll, onDeleteAll, onShareAll, onMoveAll, onCopyAll, tooManyForCopy, onClear, isBusy } = shown;
  const tooManyForShare = shareableCount > MAX_BULK_SHARE_COUNT;
  const actions = [
    { key: 'download', icon: Download, label: t('bulk.download'), onClick: onDownloadAll },
    ...(shareableCount > 0 ? [{ key: 'share', icon: Users, label: t('bulk.share'), onClick: onShareAll, problem: tooManyForShare ? t('bulk.tooManyForShare') : undefined }] : []),
    { key: 'move', icon: FolderInput, label: t('bulk.move'), onClick: onMoveAll },
    { key: 'copy', icon: Copy, label: t('copy.action'), onClick: onCopyAll, problem: tooManyForCopy ? t('copy.tooMany', { max: MAX_COPIES_AT_ONCE }) : undefined },
    { key: 'delete', icon: Trash2, label: t('bulk.delete'), onClick: onDeleteAll },
  ];

  return (
    <div data-state={isOpen ? 'open' : 'closed'} className="floating-panel fixed inset-x-0 bottom-[calc(16px+var(--safe-bottom))] z-40 flex justify-center px-4 max-md:px-2">
      {/* Phones get the bar in full width and the actions without their labels: with those it was far wider than the screen. */}
      <div className="flex min-w-0 items-center gap-3 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2.5 shadow-2xl max-md:w-full max-md:gap-1 max-md:px-2 max-md:py-1">
        <span className="shrink-0 text-sm text-[var(--text-primary)] max-md:mr-auto max-md:min-w-0 max-md:shrink max-md:truncate max-md:pl-2">{t('bulk.selectedCount', { count })}</span>
        <div className="flex min-w-0 items-center gap-2 max-md:shrink-0 max-md:gap-0">
          {actions.map(({ key, icon: Icon, label, onClick, problem }) => (
            <Button
              key={key}
              type="button"
              variant={key === 'delete' ? 'danger' : 'secondary'}
              size="sm"
              className="max-md:h-11 max-md:w-11 max-[359px]:w-9 max-md:border-transparent max-md:px-0 md:shrink-0"
              onClick={onClick}
              disabled={isBusy || problem !== undefined}
              title={problem}
              aria-label={problem ?? label}
            >
              <Icon size={14} strokeWidth={1.75} className="shrink-0 max-md:size-5 md:mr-1" />
              <span className="max-md:hidden">{label}</span>
            </Button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label={t('bulk.clear')}
          className="inline-flex shrink-0 items-center justify-center rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] max-md:size-11"
        >
          <X size={16} strokeWidth={1.75} className="max-md:size-5" />
        </button>
      </div>
    </div>
  );
}
