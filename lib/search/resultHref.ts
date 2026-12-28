import type {SearchResult} from '@/lib/api/search';
import {normalizeGroupId} from '@/lib/utils/groupId';

/** The page of a result, or `null` when it opens in a window over the search instead (tasks and files). */
export function resultHref({type, id, group}: Pick<SearchResult, 'type' | 'id' | 'group'>, locale: string): string | null {
  const groupPath = (groupId: string) => `/${locale}/groups/${encodeURIComponent(normalizeGroupId(groupId))}`;
  const itemId = encodeURIComponent(id);

  if (type === 'group') return groupPath(id);
  if (type === 'post') return group ? `${groupPath(group.id)}/posts/${itemId}` : `/${locale}/posts/${itemId}`;
  if (type === 'minutes' && group) return `${groupPath(group.id)}/minutes/${itemId}`;
  return null;
}
