'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export interface EntityOption {
  id: string;
  label: string;
  sub?: string | undefined;
}

interface EntityMultiSelectProps {
  options: EntityOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
}

const MAX_RESULTS = 50;

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function EntityMultiSelect({ options, selectedIds, onChange, placeholder }: EntityMultiSelectProps) {
  const t = useTranslations('files');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const byId = useMemo(() => new Map(options.map((option) => [option.id, option])), [options]);

  const results = useMemo(() => {
    const needle = normalize(query.trim());
    return options
      .filter((option) => !selectedSet.has(option.id))
      .filter((option) => !needle || normalize(`${option.label} ${option.sub ?? ''}`).includes(needle))
      .slice(0, MAX_RESULTS);
  }, [options, query, selectedSet]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const add = (id: string) => {
    onChange([...selectedIds, id]);
    setQuery('');
  };

  const remove = (id: string) => onChange(selectedIds.filter((value) => value !== id));

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const pick = results[activeIndex];
      if (pick) add(pick.id);
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && !query && selectedIds.length > 0) {
      remove(selectedIds[selectedIds.length - 1]);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 focus-within:border-[var(--accent,var(--border-subtle))]">
        {selectedIds.map((id) => (
          <span
            key={id}
            className="flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-xs text-[var(--text-primary)]"
          >
            {byId.get(id)?.label ?? id}
            <button
              type="button"
              aria-label={t('admin.removeItem')}
              onClick={() => remove(id)}
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="entity-multiselect-list"
          value={query}
          placeholder={placeholder ?? t('admin.searchPlaceholder')}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="min-w-[140px] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--text-primary)] outline-none"
        />
      </div>

      {open && (
        <ul
          id="entity-multiselect-list"
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-lg"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[var(--text-tertiary)]">{t('admin.noResults')}</li>
          ) : (
            results.map((option, index) => (
              <li
                key={option.id}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => {
                  event.preventDefault();
                  add(option.id);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`cursor-pointer px-3 py-1.5 text-sm ${
                  index === activeIndex ? 'bg-[var(--bg-elevated)]' : ''
                }`}
              >
                <span className="text-[var(--text-primary)]">{option.label}</span>
                {option.sub && <span className="ml-2 text-xs text-[var(--text-tertiary)]">{option.sub}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
