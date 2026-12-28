import apiClient from './client';

export const SEARCH_TYPES = ['task', 'post', 'minutes', 'file', 'group'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/** `[start, end)` positions, as `String.slice` takes them. */
export type HighlightRange = [start: number, end: number];

/** What the server refuses above. */
export const SEARCH_LIMITS = {query: 200, offset: 1000} as const;

interface SearchResultBase {
  /** For the item's own endpoints. Different in every answer, so it is no list key. */
  id: string;
  /** The same for the same item in every answer. Not an id. */
  key: string;
  /** Plain text that may contain `<`, like `snippet`: never to be used as HTML. */
  title: string;
  snippet: string | null;
  highlights: {title: HighlightRange[]; snippet: HighlightRange[]};
  matched_in: 'title' | 'content' | 'comment' | 'agenda';
  /** `null` when the item has no group, or the user is not a member of it (e.g. a file shared directly). */
  group: {id: string; name: string} | null;
  score: number;
  updated_at: string;
}

interface SearchExtras {
  task: {
    issue_key: string;
    status: string;
    priority: string | null;
    task_type: string;
    due_at: string | null;
    is_archived: boolean;
  };
  post: {status: string; is_global: boolean};
  minutes: {status: string; meeting_date: string; is_archived: boolean};
  file: {
    mime_type: string | null;
    size_bytes: number | null;
    scope: string;
    is_owner: boolean;
    has_thumbnail: boolean;
  };
  group: Record<string, never>;
}

export type SearchResult = {[T in SearchType]: SearchResultBase & {type: T; extra: SearchExtras[T]}}[SearchType];

export interface SearchResponse {
  total: number;
  counts: Partial<Record<SearchType, number>>;
  /** There were hardly any exact matches, so similarly written titles stand at the end of the list. */
  fuzzy: boolean;
  limit: number;
  offset: number;
  results: SearchResult[];
}

export interface SearchPayload {
  query: string;
  types?: SearchType[];
  group_ids?: string[];
  /** By the last change of the item, in UTC unless it says otherwise. */
  date_from?: string;
  date_to?: string;
  mine?: boolean;
  include_archived?: boolean;
  limit?: number;
  offset?: number;
}

export interface SimilarPayload {
  type: SearchType;
  id: string;
  /** Without it, only items of the same `type` are found. */
  types?: SearchType[];
  limit?: number;
}

export const searchAll = (payload: SearchPayload, signal?: AbortSignal) =>
  apiClient.post<SearchResponse>('/v1/search', payload, {signal});

export const findSimilar = (payload: SimilarPayload, signal?: AbortSignal) =>
  apiClient.post<SearchResponse>('/v1/search/similar', payload, {signal});
