import type {SearchType} from '@/lib/api/search';

/** Typed first in the search field, a sign narrows the search to one type. The server itself ignores punctuation. */
export const TYPE_SIGNS: Record<SearchType, string> = {
  task: '#',
  post: '!',
  minutes: '%',
  file: '/',
  group: '@'
};

/** The type whose sign `text` starts with, and the text without the sign; `null` when there is no sign. */
export function readTypeSign(text: string): {type: SearchType; rest: string} | null {
  const start = text.trimStart();
  const found = (Object.entries(TYPE_SIGNS) as [SearchType, string][]).find(([, sign]) => start.startsWith(sign));
  return found ? {type: found[0], rest: start.slice(found[1].length).trimStart()} : null;
}
