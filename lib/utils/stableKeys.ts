/**
 * One key per item that survives a refetch. Most ids are encrypted afresh in every response, so they cannot tell that a
 * row is still the same one. `identify` returns something that can: a creation time, a UUID. Repeats get a number.
 */
export function stableKeys<T>(items: readonly T[], identify: (item: T) => string): string[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const key = identify(item);
    const repeats = seen.get(key) ?? 0;
    seen.set(key, repeats + 1);
    return repeats === 0 ? key : `${key}#${repeats}`;
  });
}
