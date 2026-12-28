import {SEARCH_TYPES, type SearchPayload, type SearchType, type SimilarPayload} from '@/lib/api/search';

/** The item whose like is looked for. */
export interface SimilarSource {
  type: SearchType;
  id: string;
  title: string;
}

export interface SearchFilters {
  /** Empty for every group. */
  groupId: string;
  /** Days as a date input gives them (`2026-12-28`); empty for no limit. */
  from: string;
  to: string;
  mine: boolean;
  archived: boolean;
}

export const NO_FILTERS: SearchFilters = {groupId: '', from: '', to: '', mine: false, archived: false};

export const countFilters = ({groupId, from, to, mine, archived}: SearchFilters): number =>
  [groupId, from || to, mine, archived].filter(Boolean).length;

export type SearchRequest = {kind: 'query'; payload: SearchPayload} | {kind: 'similar'; payload: SimilarPayload};

/** The first or the last moment of a day where the user is. The server would take a bare date for midnight in UTC. */
function dayLimit(day: string, time: string): string | undefined {
  const limit = new Date(`${day}T${time}`);
  return day && !Number.isNaN(limit.getTime()) ? limit.toISOString() : undefined;
}

/** What to ask the server for; `null` while there is nothing to look for. Filters that are not set are left out. */
export function buildQueryRequest(text: string, type: SearchType | null, filters: SearchFilters): SearchRequest | null {
  const query = text.trim();
  if (!query) return null;
  const from = dayLimit(filters.from, '00:00:00');
  const to = dayLimit(filters.to, '23:59:59.999');
  return {
    kind: 'query',
    payload: {
      query,
      ...(type ? {types: [type]} : {}),
      ...(filters.groupId ? {group_ids: [filters.groupId]} : {}),
      ...(from ? {date_from: from} : {}),
      ...(to ? {date_to: to} : {}),
      ...(filters.mine ? {mine: true} : {}),
      ...(filters.archived ? {include_archived: true} : {})
    }
  };
}

/** Unlike in a search, no `types` would mean the source's own type here, so "every type" has to be spelled out. */
export const buildSimilarRequest = ({type, id}: SimilarSource, only: SearchType | null): SearchRequest => ({
  kind: 'similar',
  payload: {type, id, types: only ? [only] : [...SEARCH_TYPES]}
});
