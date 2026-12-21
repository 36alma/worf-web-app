import { useEffect, useState } from 'react';
import { listGroupShares } from '@/lib/api/files';

/**
 * Names of the groups each file is shared with, keyed by file id.
 *
 * The file list response carries no group info, so this resolves it per file via
 * `share/group/list` (rate limit: 20 calls / 5 min). Results are cached for the
 * session, only the caller's own files are asked (others would be 403), and the
 * loader stops for a while after a 429 instead of hammering the endpoint.
 */
const cache = new Map<string, string[]>();
const inFlight = new Set<string>();
let pausedUntil = 0;

const statusOf = (error: unknown): number | undefined => {
  const e = error as { response?: { status?: number }; status?: number } | null;
  return e?.response?.status ?? e?.status;
};

export function useFileGroupNames(fileIds: string[], enabled: boolean): Record<string, string[]> {
  const [, setVersion] = useState(0);
  const key = fileIds.join('|');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const queue = fileIds.filter((id) => !cache.has(id) && !inFlight.has(id));

    const worker = async () => {
      for (;;) {
        if (cancelled || Date.now() < pausedUntil) return;
        const id = queue.shift();
        if (!id) return;
        inFlight.add(id);
        try {
          const response = await listGroupShares(id);
          cache.set(id, response.data.groups.map((group) => group.group_name));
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
  }, [key, enabled]);

  const result: Record<string, string[]> = {};
  for (const id of fileIds) {
    const names = cache.get(id);
    if (names) result[id] = names;
  }
  return result;
}
