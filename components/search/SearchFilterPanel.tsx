'use client';

import {useTranslations} from 'next-intl';
import {Input} from '@/components/ui/Input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {useUserGroups} from '@/hooks/useUserGroups';
import {countFilters, NO_FILTERS, type SearchFilters} from '@/lib/search/request';
import FilterChip from './FilterChip';

const ALL_GROUPS = '__all__';

export interface SearchFilterPanelProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

/** Everything a search can be narrowed by besides the type. */
export default function SearchFilterPanel({filters, onChange}: SearchFilterPanelProps) {
  const t = useTranslations('search.filters');
  const {groups} = useUserGroups();
  const set = (patch: Partial<SearchFilters>) => onChange({...filters, ...patch});

  return (
    <div className="motion-fade-in flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface-1 p-3">
      <div className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs text-fg-muted">
        {t('group')}
        <Select value={filters.groupId || ALL_GROUPS} onValueChange={(value) => set({groupId: value === ALL_GROUPS ? '' : value})}>
          <SelectTrigger className="w-full" aria-label={t('group')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_GROUPS}>{t('all_groups')}</SelectItem>
            {groups.map((group) => (
              <SelectItem key={group.id} value={group.id}>
                {group.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 text-xs text-fg-muted">
        {t('from')}
        <Input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => set({from: event.target.value})} />
      </label>
      <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 text-xs text-fg-muted">
        {t('to')}
        <Input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => set({to: event.target.value})} />
      </label>
      <div className="flex w-full flex-wrap items-center gap-2">
        <FilterChip isOn={filters.mine} onClick={() => set({mine: !filters.mine})}>
          {t('mine')}
        </FilterChip>
        <FilterChip isOn={filters.archived} onClick={() => set({archived: !filters.archived})}>
          {t('archived')}
        </FilterChip>
        {countFilters(filters) > 0 && (
          <button type="button" onClick={() => onChange(NO_FILTERS)} className="ml-auto rounded-md px-2 py-1 text-xs text-fg-secondary hover:bg-surface-2 hover:text-fg">
            {t('clear')}
          </button>
        )}
      </div>
    </div>
  );
}
