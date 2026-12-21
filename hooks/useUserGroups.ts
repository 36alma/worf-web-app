'use client';

import {useEffect, useState} from 'react';
import {getUserGroups} from '@/lib/api/groups';
import {parseUserGroups, type UserGroupSummary} from '@/lib/utils/userGroups';

const TTL_MS = 5 * 60 * 1000;
const NO_GROUPS: UserGroupSummary[] = [];
let cache: {at: number; groups: UserGroupSummary[]} | null = null;
/** Widgets mounting together all ask at once; they share the one request instead of each sending their own. */
let inflight: Promise<UserGroupSummary[]> | null = null;

/** The sidebar keeps its own, longer-lived copy of the answer here. */
export const GROUPS_CACHE_KEY = 'worf_user_groups_cache';
const GROUPS_CHANGED = 'worf:groups-changed';

/** To be called when a group has been created, renamed or deleted: the lists of groups on the screen load again. */
export function notifyGroupsChanged() {
  cache = null;
  localStorage.removeItem(GROUPS_CACHE_KEY);
  window.dispatchEvent(new Event(GROUPS_CHANGED));
}

/** Calls `reload` after `notifyGroupsChanged`. */
export function useGroupsChanged(reload: () => void) {
  useEffect(() => {
    window.addEventListener(GROUPS_CHANGED, reload);
    return () => window.removeEventListener(GROUPS_CHANGED, reload);
  }, [reload]);
}

const freshGroups = () => (cache && Date.now() - cache.at < TTL_MS ? cache.groups : null);

/** The groups of the signed-in user, from the cache while it is fresh. */
export function loadUserGroups(): Promise<UserGroupSummary[]> {
  const fresh = freshGroups();
  if (fresh) return Promise.resolve(fresh);
  inflight ??= getUserGroups()
    .then(({data}) => {
      const groups = parseUserGroups(data);
      cache = {at: Date.now(), groups};
      return groups;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export interface UseUserGroupsResult {
  groups: UserGroupSummary[];
  loading: boolean;
  failed: boolean;
}

/** The groups the signed-in user belongs to (`id` in its raw form + `name`), fetched once and cached for a few minutes. */
export function useUserGroups(enabled = true): UseUserGroupsResult {
  const [answer, setAnswer] = useState<{groups: UserGroupSummary[]; failed: boolean} | null>(() => {
    const groups = freshGroups();
    return groups && {groups, failed: false};
  });

  useEffect(() => {
    if (!enabled || answer) return;
    let mounted = true;
    loadUserGroups()
      .then((groups) => ({groups, failed: false}))
      .catch(() => ({groups: NO_GROUPS, failed: true}))
      .then((next) => mounted && setAnswer(next));
    return () => {
      mounted = false;
    };
  }, [enabled, answer]);

  return {groups: answer?.groups ?? NO_GROUPS, loading: enabled && !answer, failed: answer?.failed ?? false};
}
