'use client';

import { useEffect, useState, useCallback } from 'react';
import { Trash2, UserPlus, Users, Loader2 } from 'lucide-react';
import { useGroupPermission } from '@/components/providers/GroupPermissionContext';
import { 
  getGroupMembers, 
  addUserToGroup, 
  removeUserFromGroup, 
  getGroupRolesNonAdmin,
  modifyGroupMemberRoleNonAdmin,
  getAllUsersPre
} from '@/lib/api/groups';
import { usePermissionStore } from '@/lib/store/permissionStore';
import { useAuthStore } from '@/lib/store/authStore';
import Button from '@/components/ui/Button';

import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { useReloadable } from '@/hooks/useReloadable';
import { stableKeys } from '@/lib/utils/stableKeys';
import { Input } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import toast from 'react-hot-toast';
import { Search, UserPlus2, UserCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';

const NO_MEMBERS: any[] = [];

/** The name's field differs from endpoint to endpoint. */
const nameOf = (person: any): string =>
  person.full_name || person.fullname || person.name || person.user_name || person.username || '';
const personKey = (person: any): string => person.email || nameOf(person);
const roleNameOf = (role: any): string => role.group_role_name || role.name;

interface GroupMembersTabProps {
  /** Called with the size of the list whenever it is loaded. */
  onCount?: (count: number) => void;
}

export function GroupMembersTab({ onCount }: GroupMembersTabProps) {
  const t = useTranslations('group_detail.members');
  const { groupId, hasPermission } = useGroupPermission();
  const { systemPermissions } = usePermissionStore();
  const { user } = useAuthStore();
  
  // Data States
  const [roles, setRoles] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);

  // UI States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [memberToRemove, setMemberToRemove] = useState<any | null>(null);
  const { busyKeys, runBusy } = useBusyKeys();
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [limit, setLimit] = useState(200);

  const loadMembers = useCallback(async (): Promise<any[]> => {
    try {
      const res = await getGroupMembers(groupId);
      const list: any[] = Array.isArray(res.data) ? res.data : res.data?.users || res.data?.data || [];
      onCount?.(list.length);
      return list;
    } catch (err) {
      console.error('Failed to fetch members', err);
      toast.error(t('error'));
      throw err;
    }
  }, [groupId, t, onCount]);
  const { data, isInitialLoading, reload } = useReloadable(loadMembers, groupId);
  const members = data ?? NO_MEMBERS;
  const memberKeys = stableKeys(members, personKey);

  // Permissions (Silent Policy)
  // Check both group-level and system-level permissions.
  // Fallback: If user is a "Leader", allow member management for better UX.
  const isLeader = members.find(m => (m.user_id || m.id) === user?.id)?.group_role_name?.toLowerCase().includes('leader');
  
  const canAdd = hasPermission('group.create.add.usertogroup') || 
                 systemPermissions['group.create.add.usertogroup'] || 
                 isLeader;
                 
  const canRemove = hasPermission('group.delete.remove.userfromgroup') || 
                    systemPermissions['group.delete.remove.userfromgroup'] || 
                    isLeader;
                    
  const canModifyRole = hasPermission('group.role.modify') || 
                        systemPermissions['group.role.modify'] || 
                        isLeader;

  const fetchRoles = useCallback(async () => {
    try {
      const res = await getGroupRolesNonAdmin(groupId);
      const data = Array.isArray(res.data) 
        ? res.data 
        : res.data?.group_roles || res.data?.roles || res.data?.data || [];
      setRoles(data);
    } catch (err) {
      console.error('Failed to fetch roles', err);
    }
  }, [groupId]);

  const fetchAllUsers = useCallback(async () => {
    try {
      setIsLoadingUsers(true);
      const res = await getAllUsersPre(limit);
      const data = res.data?.message || res.data?.users || res.data || [];
      setAllUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch all users', err);
    } finally {
      setIsLoadingUsers(false);
    }
  }, [limit]);

  useEffect(() => {
    void fetchRoles();
  }, [fetchRoles]);

  useEffect(() => {
    if (isAddModalOpen) {
      fetchAllUsers();
    }
  }, [isAddModalOpen, fetchAllUsers]);

  /** The person's row is dimmed until the list shows the change. */
  const change = (person: any, request: (userId: string) => Promise<unknown>, success: string) =>
    runBusy([personKey(person)], async () => {
      try {
        await request(person.user_id || person.id);
        toast.success(success);
        await reload();
      } catch (err: any) {
        toast.error(err.response?.data?.detail || t('error'));
        console.error(err);
      }
    });

  // The window stays open, because more people may be added.
  const handleAddMember = (person: any) => change(person, (userId) => addUserToGroup(groupId, userId), t('add_success'));

  const handleRemoveMember = () =>
    memberToRemove && change(memberToRemove, (userId) => removeUserFromGroup(groupId, userId), t('remove_success'));

  const handleRoleChange = (member: any, newRoleId: string) =>
    change(
      member,
      (userId) => modifyGroupMemberRoleNonAdmin({ group_id: groupId, user_id: userId, group_role_id: newRoleId }),
      t('role_success')
    );

  // Filter users not in group
  const usersToDisplay = allUsers
    .filter(u => {
      const uid = u.id || u.user_id;
      const uEmail = u.email;
      
      // Check if already a member by ID or Email
      const isAlreadyMember = members.some(m => 
        (m.user_id || m.id) === uid || 
        (m.email && m.email === uEmail)
      );
      
      const matchesSearch = 
        nameOf(u).toLowerCase().includes(userSearchTerm.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(userSearchTerm.toLowerCase()) ||
        (uid || '').toLowerCase().includes(userSearchTerm.toLowerCase());
      
      return !isAlreadyMember && matchesSearch;
    })
    .slice(0, 50);
  const userKeys = stableKeys(usersToDisplay, personKey);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-white flex items-center gap-2">
            <Users className="text-accent" size={20} />
            {t('title')}
          </h2>
          <p className="text-sm text-fg-secondary mt-1">{t('description')}</p>
        </div>
        {canAdd && (
          <Button 
            onClick={() => setIsAddModalOpen(true)} 
            startIcon={<UserPlus size={18} />} 
            className="bg-accent hover:bg-accent-hover text-white border-none px-6"
          >
            {t('add_button')}
          </Button>
        )}
      </div>

      {/* Another key once loaded: the members that were there already are not new. */}
      <ListMotion
        key={isInitialLoading ? 'loading' : 'members'}
        ids={memberKeys}
        className="overflow-hidden rounded-lg border border-border bg-surface-input shadow-xl"
      >
        <div className="overflow-x-auto">
          {/* Below `xl` there is no room for the columns: the parts of a row wrap below each other instead. */}
          <table className="min-w-full text-left text-sm max-xl:block">
            <thead className="border-b border-border bg-surface-2 max-xl:hidden">
              <tr>
                <th className="px-6 py-4 font-medium text-fg-secondary uppercase tracking-wider text-xs">{t('table_user')}</th>
                <th className="px-6 py-4 font-medium text-fg-secondary uppercase tracking-wider text-xs">{t('table_role')}</th>
                <th className="w-20 px-6 py-4 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 max-xl:block">
              {isInitialLoading ? (
                <tr className="max-xl:block">
                  <td colSpan={3} className="px-6 py-24 text-center max-xl:block">
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="w-8 h-8 text-accent animate-spin" />
                      <span className="text-fg-muted font-medium">{t('loading')}</span>
                    </div>
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr className="max-xl:block">
                  <td colSpan={3} className="px-6 py-24 text-center max-xl:block">
                    <div className="flex flex-col items-center gap-2 opacity-40">
                      <Users size={48} className="text-fg-muted mb-2" />
                      <p className="text-fg-secondary font-medium text-base">{t('empty')}</p>
                      <p className="text-fg-muted text-sm">{t('empty_hint')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                members.map((member, index) => {
                  const isBusy = busyKeys.has(personKey(member));

                  return (
                    <tr
                      key={memberKeys[index]}
                      data-motion-id={memberKeys[index]}
                      data-busy={isBusy || undefined}
                      className="group hover:bg-white/[0.02] transition-colors max-xl:flex max-xl:flex-wrap max-xl:items-center max-xl:gap-3 max-xl:p-4">
                      <td className="px-6 py-5 max-xl:min-w-0 max-xl:flex-[1_1_220px] max-xl:p-0">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-surface-2 text-fg-secondary border border-border font-medium text-sm">
                            {(nameOf(member) || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-white truncate xl:max-w-[200px]">
                              {nameOf(member) || t('unknown_name')}
                            </div>
                            <div className="text-[10px] text-fg-muted font-mono mt-0.5 truncate xl:max-w-[150px]">
                              {member.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 max-xl:min-w-0 max-xl:flex-[1_1_160px] max-xl:p-0">
                        <div className="xl:max-w-[200px]">
                          <Select
                            disabled={!canModifyRole || isBusy}
                            // By name first: the id may be another string here than in the list of roles.
                            value={roles.find((role) => roleNameOf(role) === member.group_role_name)?.group_role_id ?? member.group_role_id ?? ''}
                            onValueChange={(roleId) => void handleRoleChange(member, roleId)}
                          >
                            <SelectTrigger className="h-9 bg-[#1a1a1a] border-border hover:border-border transition-all">
                              <SelectValue placeholder={t('role_placeholder')} />
                              {isBusy && <Loader2 size={14} className="ml-2 animate-spin text-accent" />}
                            </SelectTrigger>
                            <SelectContent className="bg-[#1c1c1c] border-border">
                              {roles.map((role) => (
                                <SelectItem key={role.group_role_id} value={role.group_role_id}>
                                  {roleNameOf(role)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-right max-xl:p-0">
                        {canRemove && (
                          <button
                            onClick={() => setMemberToRemove(member)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-fg-muted hover:bg-danger-bg hover:text-danger transition-all active:scale-90"
                            title={t('remove_title')}
                          >
                            <Trash2 size={18} strokeWidth={1.75} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </ListMotion>

      {/* Hozzáadás Dialog */}
      {canAdd && (
        <Modal 
          open={isAddModalOpen} 
          title={t('add_modal_title')} 
          onClose={() => setIsAddModalOpen(false)}
        >
          <div className="space-y-6 pt-2">
            <div className="space-y-4">
              <div className="flex gap-2 relative">
                <Input
                  autoFocus
                  placeholder={t('search_placeholder')}
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  className="bg-[#0c0c0c] flex-1"
                />
                <select
                  className="rounded-md border border-border bg-[#0f0f18] px-2 py-1 text-sm text-white"
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                >
                  {[10, 50, 100, 150, 200].map((val) => (
                    <option key={val} value={val}>{val}</option>
                  ))}
                </select>
              </div>

              <div className="max-h-[350px] overflow-y-auto pr-1 custom-scrollbar">
                {isLoadingUsers ? (
                  <div className="flex flex-col items-center py-10 gap-3 opacity-50">
                    <Loader2 className="w-6 h-6 text-accent animate-spin" />
                    <span className="text-xs text-fg-muted">{t('loading_users')}</span>
                  </div>
                ) : (
                  <ListMotion
                    ids={userKeys}
                    scope={`${userSearchTerm}|${limit}`}
                    className="space-y-2"
                    whenEmpty={
                      <div className="motion-fade-in text-center py-10 text-fg-muted text-sm italic">
                        {t('no_more_users')}
                      </div>
                    }
                  >
                  {usersToDisplay.map((u, index) => {
                    const isBusy = busyKeys.has(personKey(u));
                    return (
                      <div
                        key={userKeys[index]}
                        data-motion-id={userKeys[index]}
                        data-busy={isBusy || undefined}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-2 border border-border hover:border-border-strong hover:bg-surface-hover transition-all group"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="w-8 h-8 shrink-0 rounded-full bg-surface-2 flex items-center justify-center text-fg-secondary font-medium text-xs">
                            {(nameOf(u) || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-white truncate">
                              {nameOf(u) || t('unknown_name')}
                            </div>
                            <div className="text-[10px] text-fg-muted truncate">
                              {u.email || t('no_email')}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => void handleAddMember(u)}
                          disabled={isBusy}
                          className="flex shrink-0 items-center gap-2 px-3 py-1.5 rounded-lg bg-accent/10 text-accent text-xs font-medium hover:bg-accent hover:text-white transition-all disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus2 size={14} />}
                          <span className="max-sm:sr-only">{t('add_button')}</span>
                        </button>
                      </div>
                    );
                  })}
                  </ListMotion>
                )}
              </div>
            </div>
            
            <div className="flex justify-end pt-2">
              <Button 
                type="button" 
                variant="secondary" 
                className="bg-surface-2 hover:bg-surface-2 border-border text-white" 
                onClick={() => setIsAddModalOpen(false)}
              >
                {t('close')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Eltávolítás AlertDialog */}
      {canRemove && (
        <ConfirmDialog
          open={!!memberToRemove}
          title={t('remove_title')}
          message={t('remove_confirm_message', { name: memberToRemove ? nameOf(memberToRemove) : '' })}
          confirmLabel={t('remove_confirm_button')}
          onCancel={() => setMemberToRemove(null)}
          onConfirm={() => void handleRemoveMember()}
        />
      )}
    </div>
  );
}
