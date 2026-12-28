import type {ReactNode} from 'react';
import {cn} from '@/lib/utils/cn';

export interface FilterChipProps {
  isOn: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}

export default function FilterChip({isOn, onClick, title, children}: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 max-md:h-9',
        isOn
          ? 'border-transparent bg-accent-muted text-[color:var(--badge-accent-text)]'
          : 'border-border text-fg-secondary hover:bg-surface-2 hover:text-fg'
      )}
    >
      {children}
    </button>
  );
}
