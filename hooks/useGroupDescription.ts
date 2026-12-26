'use client';

import {useEffect, useState} from 'react';
import {getGroup} from '@/lib/api/groups';
import type {UserGroupSummary} from '@/lib/utils/userGroups';

/** Kept with the listed group itself: when `useUserGroups` loads the list again, its groups are new objects. */
const answers = new WeakMap<UserGroupSummary, Promise<string>>();

function loadDescription(group: UserGroupSummary): Promise<string> {
  const known = answers.get(group);
  if (known) return known;
  const answer = getGroup(group.id).then(({data}) => {
    const details = data?.data ?? data;
    return String(details?.description ?? details?.group_description ?? '');
  });
  answers.set(group, answer);
  answer.catch(() => answers.delete(group));
  return answer;
}

/** The description of a listed group, asked for only if the list did not have it. Empty until known, or if there is none. */
export function useGroupDescription(group: UserGroupSummary, enabled = true): string {
  const [loaded, setLoaded] = useState('');
  const isListed = group.description !== undefined;

  useEffect(() => {
    if (!enabled || isListed) return;
    let mounted = true;
    loadDescription(group)
      .then((description) => mounted && setLoaded(description))
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [group, enabled, isListed]);

  return group.description ?? loaded;
}
