import { useEffect, useState } from 'react';
import { listGroupShares } from '@/lib/api/files';

export interface OwnFile {
  id: string;
  /** What stays the same about the file when its id changes (see `entryKey`). */
  key: string;
}

/**
 * Names of the groups each file is shared with, keyed by file id.
 *
 * The file list response carries no group info, so this resolves it per file via
 * `share/group/list` (rate limit: 20 calls / 5 min). Results are cached for the
 * session, only the caller's own files are asked (others would be 403), and the
 * loader stops for a while after a 429 instead of hammering the endpoint.
 *
 * A reload brings new ids for the same files; until those are resolved, the names known for the file are shown.
 */
const cache = new Map<string, string[]>();
const lastKnown = new Map<string, string[]>();
const inFlight = new Set<string>();
let pausedUntil = 0;

const statusOf = (error: unknown): number | undefined => {
  const e = error as { response?: { status?: number }; status?: number } | null;
  return e?.response?.status ?? e?.status;
};

export function useFileGroupNames(files: OwnFile[], enabled: boolean): Record<string, string[]> {
  const [, setVersion] = useState(0);
  const idList = files.map((file) => file.id).join('|');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const queue = files.filter(({ id }) => !cache.has(id) && !inFlight.has(id));

    const worker = async () => {
      for (;;) {
        if (cancelled || Date.now() < pausedUntil) return;
        const file = queue.shift();
        if (!file) return;
        const { id, key } = file;
        inFlight.add(id);
        try {
          const response = await listGroupShares(id);
          const names = response.data.groups.map((group) => group.group_name);
          cache.set(id, names);
          lastKnown.set(key, names);
        } catch (error) {
          const status = statusOf(error);
          if (status === 429) pausedUntil = Date.now() + 60_000;
          else cache.set(id, []);
        } finally {
          inFlight.delete(id);
          if (!cancelled) setVersion((v) => v + 1);
        }
      }
    };

    void Promise.all([worker(), worker(), worker()]);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idList, enabled]);

  const result: Record<string, string[]> = {};
  for (const { id, key } of files) {
    const names = cache.get(id) ?? lastKnown.get(key);
    if (names) result[id] = names;
  }
  return result;
}
