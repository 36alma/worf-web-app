'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import PopOnChange from '@/components/ui/PopOnChange';
import { cn } from '@/lib/utils/cn';
import { getEntryName, type FsEntry } from './entryTypes';

export interface EntryCheckboxProps {
  entry: FsEntry;
  isSelected: boolean;
  onToggle: (entry: FsEntry) => void;
  className?: string;
}

/**
 * Tells in the selection mode whether an entry is selected. Presses go through to the entry, all of which can be
 * clicked then (see `useEntrySelection`); the checkbox itself is for the keyboard and for screen readers.
 */
export default function EntryCheckbox({ entry, isSelected, onToggle, className }: EntryCheckboxProps) {
  const t = useTranslations('files');
  return (
    <PopOnChange value={isSelected} className={cn('pointer-events-none relative size-[22px] shrink-0 sm:size-[18px]', className)}>
      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => onToggle(entry)}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          // These would start to drag the entry.
          if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
        }}
        aria-label={`${t('table.selectRow')}: ${getEntryName(entry)}`}
        className="m-0 size-full min-h-0 appearance-none rounded-full border-2 border-[var(--text-tertiary)] checked:border-[var(--accent)] checked:bg-[var(--accent)]"
      />
      {isSelected && <Check aria-hidden strokeWidth={3} className="absolute inset-0 m-auto size-3.5 text-white sm:size-3" />}
    </PopOnChange>
  );
}
