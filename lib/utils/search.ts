/** Case- and accent-insensitive text for searching: "Jegyzőkönyv" → "jegyzokonyv". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every word of the query must occur in at least one of the fields (accent/case-insensitive). An empty query matches. */
export function matchesSearch(fields: Array<string | null | undefined>, query: string): boolean {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(' '));
  return words.every((word) => haystack.includes(word));
}
