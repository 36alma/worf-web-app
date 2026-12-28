'use client';

import {useCallback, useEffect, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useGroupPermission} from '@/components/providers/GroupPermissionContext';
import FindSimilarButton from '@/components/search/FindSimilarButton';
import PopOnChange from '@/components/ui/PopOnChange';
import {GroupTabsContainer} from './components/GroupTabsContainer';
import {useReloadable} from '@/hooks/useReloadable';
import {getGroup, getGroupMembers} from '@/lib/api/groups';
import {useUiStore} from '@/lib/store/uiStore';
import {getDateLocale} from '@/lib/utils/calendarHelpers';

export default function GroupDetailPage() {
  const t = useTranslations('group_detail.header');
  const tg = useTranslations('groups');
  const locale = useLocale();
  const {groupId, isLoading: permissionsLoading} = useGroupPermission();
  const setSelectedGroupId = useUiStore((state) => state.setSelectedGroupId);
  const [memberCount, setMemberCount] = useState<number>(0);

  const loadGroup = useCallback(async (): Promise<any> => {
    try {
      const {data} = await getGroup(groupId);
      return data?.data || data;
    } catch (error) {
      console.error('Failed to fetch group metadata:', error);
      throw error;
    }
  }, [groupId]);
  const {data: groupData, isInitialLoading, reload} = useReloadable(loadGroup, groupId);

  // The members tab reports a change of the list; until it is opened, the number comes from here.
  useEffect(() => {
    getGroupMembers(groupId)
      .then(({data}) => setMemberCount((Array.isArray(data) ? data : data?.users || data?.data || []).length))
      .catch((error) => console.error('Failed to fetch group members:', error));
  }, [groupId]);

  // The name in the sidebar and in the breadcrumb is always the one that the server has.
  const savedName = groupData?.name || groupData?.group_name;
  useEffect(() => {
    if (savedName) setSelectedGroupId(groupId, savedName);
  }, [groupId, savedName, setSelectedGroupId]);

  if (permissionsLoading || isInitialLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto space-y-6 mt-4">
        <div className="h-24 w-full animate-pulse rounded-xl bg-[var(--bg-elevated)]" />
        <div className="flex flex-col gap-6 md:flex-row">
          <div className="h-14 animate-pulse rounded-xl bg-[var(--bg-elevated)] md:h-64 md:w-64" />
          <div className="h-96 animate-pulse rounded-xl bg-[var(--bg-elevated)] md:flex-1" />
        </div>
      </div>
    );
  }

  // Get first letter of group name for monogram
  const groupName = groupData?.name || groupData?.group_name || tg('card_title');
  const monogram = groupName.charAt(0).toUpperCase();
  // Format creation date if available
  const createdDate = groupData?.created_at 
    ? new Date(groupData.created_at).toLocaleDateString(getDateLocale(locale), { year: 'numeric', month: 'long', day: 'numeric' })
    : t('created_unknown');

  return (
    <div className="motion-fade-in w-full max-w-6xl mx-auto space-y-6 mt-4">
      {/* Page Header */}
      <div className="flex items-center gap-4 bg-[#1a1a1a] border border-white/5 p-4 sm:p-6 rounded-xl">
        <div className="flex shrink-0 items-center justify-center w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-accent text-white text-xl sm:text-2xl font-medium">
          {monogram}
        </div>
        <div className="flex min-w-0 flex-col">
          <h1 className="break-words text-xl sm:text-2xl font-bold text-white tracking-tight">
            {groupName}
          </h1>
          <div className="text-sm text-fg-secondary mt-1">
            {t('created', {date: createdDate})}
            <span className="mx-2">&middot;</span>
            <span className="whitespace-nowrap">
              {t.rich('members', {
                count: memberCount,
                n: (number) => <PopOnChange value={memberCount}>{number}</PopOnChange>
              })}
            </span>
          </div>
        </div>
        <div className="ml-auto shrink-0">
          <FindSimilarButton type="group" id={groupId} title={groupName} />
        </div>
      </div>
      
      {/* Tabs / Sidebar Layout */}
      <GroupTabsContainer
        groupData={groupData}
        onSaved={reload}
        onMemberCount={setMemberCount}
      />
    </div>
  );
}
