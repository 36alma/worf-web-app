'use client';

import { useGroupPermission } from '@/components/providers/GroupPermissionContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { GroupGeneralTab } from './GroupGeneralTab';
import { GroupMembersTab } from './GroupMembersTab';
import { GroupRolesTab } from './GroupRolesTab';
import { Settings, Users, Shield } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** On narrow screens the tabs share one line, each with its icon above its name. */
const TAB_CLASS =
  'flex-1 flex-col gap-1 rounded-none px-1 py-2 text-xs md:flex-none md:flex-row md:justify-start md:gap-2 md:px-4 md:py-3 md:text-base focus-visible:ring-inset data-[state=inactive]:hover:bg-surface-hover data-[state=active]:text-accent before:rounded-none before:border-b-2 md:before:border-b-0 md:before:border-l-2 before:border-transparent data-[state=active]:before:border-accent data-[state=active]:before:bg-accent/10';
const TAB_ICON_CLASS = 'w-5 h-5 md:mr-3';

interface GroupTabsContainerProps {
  groupData?: any;
  onSaved?: () => Promise<void>;
  onMemberCount?: (count: number) => void;
}

export function GroupTabsContainer({ groupData, onSaved, onMemberCount }: GroupTabsContainerProps) {
  const t = useTranslations('group_detail.tabs');
  const { hasPermission } = useGroupPermission();
  const canGetRoles = hasPermission('group.role.get');

  return (
    <div className="mt-6">
      <Tabs defaultValue="general" className="flex flex-col md:flex-row gap-4 md:gap-6" orientation="vertical">
        {/* Sidebar Nav */}
        <div className="w-full md:w-64 shrink-0">
          <TabsList indicator={false} className="flex w-full overflow-hidden bg-transparent p-0 md:flex-col">
            <TabsTrigger value="general" className={TAB_CLASS}>
              <Settings className={TAB_ICON_CLASS} />
              {t('general')}
            </TabsTrigger>
            <TabsTrigger value="members" className={TAB_CLASS}>
              <Users className={TAB_ICON_CLASS} />
              {t('members')}
            </TabsTrigger>
            {canGetRoles && (
              <TabsTrigger value="roles" className={TAB_CLASS}>
                <Shield className={TAB_ICON_CLASS} />
                {t('roles')}
              </TabsTrigger>
            )}
          </TabsList>
        </div>
        
        {/* Content Area */}
        <div className="flex-1 min-w-0 bg-[#1a1a1a] ring-1 ring-white/5 rounded-xl p-4 sm:p-6">
          <TabsContent value="general" className="mt-0 outline-none">
            <GroupGeneralTab groupData={groupData} onSaved={onSaved} />
          </TabsContent>
          <TabsContent value="members" className="mt-0 outline-none">
            <GroupMembersTab onCount={onMemberCount} />
          </TabsContent>
          {canGetRoles && (
            <TabsContent value="roles" className="mt-0 outline-none">
              <GroupRolesTab />
            </TabsContent>
          )}
        </div>
      </Tabs>
    </div>
  );
}
