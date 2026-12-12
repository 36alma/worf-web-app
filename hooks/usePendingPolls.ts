'use client';

import {useEffect, useState} from 'react';
import {listInbox} from '@/lib/api/notifications';
import {getPoll} from '@/lib/api/polls';
import {normalizePoll} from '@/lib/polls/model';
import type {InboxItem} from '@/lib/types/notifications';

const MAX_CHECKED = 10;
const REFRESH_MS = 60_000;

/** Distinct polls (by entity id) mentioned by the unread POLL notifications, newest first. */
export function pollTargets(items: InboxItem[]): Array<{pollId: string; groupId: string; groupName: string | null}> {
  const seen = new Set<string>();
  const targets: Array<{pollId: string; groupId: string; groupName: string | null}> = [];
  for (const item of items) {
    if (item.entity?.type !== 'poll' || !item.group_id || seen.has(item.entity.id)) continue;
    seen.add(item.entity.id);
    targets.push({pollId: item.entity.id, groupId: item.group_id, groupName: item.group_name});
  }
  return targets;
}

export interface UsePendingPollsOptions {
  enabled?: boolean;
  /**
   * Count only this group's polls (group mode); `''` = every group. Matched by name: the group ids in notifications
   * are opaque and differ on every response, so they cannot be compared with the route's id.
   */
  groupName?: string;
  /** Refetch whenever this changes (e.g. the route), so a vote is reflected once the user is back. */
  refreshKey?: string;
}

/**
 * The sidebar "to do" for polls: there is no global pending-polls endpoint, so the unread POLL notifications are
 * the candidates (the backend has no POLL category filter, so they are picked by entity type) and each is confirmed with `poll/get` — only `ACTIVE` polls the user has not voted in count.
 * Group ids in notifications are opaque and change per response, so they are only ever sent back verbatim.
 */
export function usePendingPolls({enabled = true, groupName = '', refreshKey = ''}: UsePendingPollsOptions = {}) {
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;

    const run = async () => {
      try {
        const {data} = await listInbox({filter: 'unread', load_number: 50});
        const targets = pollTargets(data.items ?? []).slice(0, MAX_CHECKED);
        const polls = await Promise.all(
          targets.map(async ({pollId, groupId: gid, groupName: name}) => {
            try {
              const {data: raw} = await getPoll({group_id: gid, poll_id: pollId});
              return {poll: normalizePoll(raw), groupName: name};
            } catch {
              return null;
            }
          })
        );
        if (!mounted) return;
        const pending = polls.filter(
          (entry) => entry && entry.poll.status === 'ACTIVE' && !entry.poll.hasVoted && (!groupName || entry.groupName === groupName)
        );
        setTotal(pending.length);
      } catch {
        if (mounted) setTotal(0);
      }
    };

    void run();
    const id = setInterval(() => void run(), REFRESH_MS);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, [enabled, groupName, refreshKey]);

  return {total};
}
