export interface StoredCookie {
  value: string;
  options?: Record<string, unknown>;
}

/** An in-memory stand-in for what `cookies()` of `next/headers` gives. */
export function createCookieJar(initial: Record<string, string> = {}) {
  const store = new Map<string, StoredCookie>(Object.entries(initial).map(([name, value]) => [name, {value}]));
  return {
    store,
    get: (name: string) => store.get(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      store.set(name, {value, options});
    },
    delete: (name: string) => {
      store.delete(name);
    },
    names: () => [...store.keys()].sort()
  };
}

export type CookieJar = ReturnType<typeof createCookieJar>;
