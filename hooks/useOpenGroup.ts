'use client';

import {useEffect} from 'react';
import {getGroup} from '@/lib/api/groups';
import {useUiStore} from '@/lib/store/uiStore';
import type {UserGroupSummary} from '@/lib/utils/userGroups';

/**
 * Makes the group whose page is open the selected one, with its name for the sidebar and the breadcrumb.
 *
 * The backend writes the id of a group differently in every answer. A link from the dashboard or from a notification, and
 * any link once the list has been loaded again, holds an id that the list does not have: then the name is asked for.
 *
 * `groups` is the user's list of groups, `null` until it is loaded.
 */
export function useOpenGroup(groupId: string, groups: UserGroupSummary[] | null) {
  const {selectedGroupId, selectedGroupName, setSelectedGroupId} = useUiStore();
  const listedName = groups?.find((group) => group.id === groupId)?.name;

  useEffect(() => {
    if (!groupId) return;
    if (groupId !== selectedGroupId) {
      // Until it is known, no name rather than that of the group left behind.
      setSelectedGroupId(groupId, listedName ?? '');
    } else if (listedName && listedName !== selectedGroupName) {
      setSelectedGroupId(groupId, listedName);
    }
  }, [groupId, listedName, selectedGroupId, selectedGroupName, setSelectedGroupId]);

  const isUnlisted = groupId !== '' && groups !== null && listedName === undefined;
  useEffect(() => {
    if (!isUnlisted) return;
    let mounted = true;
    getGroup(groupId)
      .then(({data}) => String((data?.data ?? data)?.name ?? ''))
      // Not (or no longer) the user's group. No redirect: with the permission guard of `AppShell` it would never end.
      .catch(() => '')
      .then((name) => mounted && setSelectedGroupId(groupId, name));
    return () => {
      mounted = false;
    };
  }, [groupId, isUnlisted, setSelectedGroupId]);
}
