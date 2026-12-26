'use client';

import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {UserPlus, Users} from 'lucide-react';
import toast from 'react-hot-toast';
import {useTranslations} from 'next-intl';
import {
  addUserToGroup,
  removeUserFromGroup,
  setGroupMemberRole
} from '@/lib/api/groups';
import {getAdminGroupMembers, getAdminUserProfile, getAdminUsersNotInGroup} from '@/lib/api/admin';
import {hasPermissionRequirement} from '@/lib/permissions/access';
import {usePermissionStore} from '@/lib/store/permissionStore';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DataTable from '@/components/ui/DataTable';
import ListMotion from '@/components/ui/ListMotion';
import Modal from '@/components/ui/Modal';
import Skeleton from '@/components/ui/Skeleton';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useReloadable} from '@/hooks/useReloadable';
import GroupRolePickerModal from '@/components/groups/GroupRolePickerModal';
import {stableKeys} from '@/lib/utils/stableKeys';

type Raw = Record<string, unknown>;

type UserRow = {
  user_id: string;
  full_name: string;
  email: string;
  username: string;
  group_role_id?: string;
  group_role_name?: string;
};
const PAGE_SIZE = 20;
const NO_USERS: UserRow[] = [];

const userKey = (user: UserRow) => user.email || user.full_name;

const pickArray = (input: unknown): unknown[] => {
  if (Array.isArray(input)) return input;
  if (!input || typeof input !== 'object') return [];
  const src = input as Raw;
  const direct = 'data' in src ? (src.data as unknown) : input;
  if (Array.isArray(direct)) return direct;
  if (!direct || typeof direct !== 'object') return [];
  const obj = direct as Raw;
  const keys = ['users', 'group_users', 'items', 'rows', 'result', 'group_roles', 'roles'];
  for (const k of keys) {
    const v = obj[k];
    if (Array.isArray(v)) return v;
  }
  return [];
};

const toUsers = (payload: unknown): UserRow[] =>
  pickArray(payload)
    .map((item): UserRow | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Raw;
      const user_id = typeof row.user_id === 'string' ? row.user_id.trim() : String(row.user_id ?? '').trim();
      if (!user_id) return null;
      const email = String(row.email ?? '');
      return {
        user_id,
        full_name: String(row.full_name ?? row.fullname ?? row.name ?? email),
        email,
        username: String(row.username ?? email.split('@')[0] ?? ''),
        group_role_id: row.group_role_id ? String(row.group_role_id) : undefined,
        group_role_name: row.group_role_name ? String(row.group_role_name) : undefined
      };
    })
    .filter((u): u is UserRow => u !== null);

/** Who a card is about; `children` is a further line under the e-mail address. */
function Person({user, children}: {user: UserRow; children?: ReactNode}) {
  return (
    <>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-subtle)] text-sm font-medium text-[var(--accent)]">
        {(user.full_name || user.email).charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{user.full_name || '—'}</p>
        <p className="truncate text-xs text-[var(--text-secondary)]">{user.email || '—'}</p>
        {children}
      </div>
    </>
  );
}

export default function UserGroupRolesAssignment({groupId}: {groupId: string}) {
  const t = useTranslations('admin.userGroupRoles');
  const a = useTranslations('admin');
  const tm = useTranslations('group_detail.members');
  const {systemPermissions, isSystemPermissionsLoaded} = usePermissionStore();

  const canAddMember =
    isSystemPermissionsLoaded && hasPermissionRequirement(systemPermissions, {anyOf: ['group.create.add.usertogroup']});
  const canRemoveMember =
    isSystemPermissionsLoaded &&
    hasPermissionRequirement(systemPermissions, {anyOf: ['group.delete.remove.userfromgroup']});
  const canManageRoles =
    isSystemPermissionsLoaded && hasPermissionRequirement(systemPermissions, {anyOf: ['group.admin.role.management']});

  const [availableUsers, setAvailableUsers] = useState<UserRow[]>([]);
  const [availableUsersLoading, setAvailableUsersLoading] = useState(false);
  /** 0 until the first page has been loaded. */
  const [availableUsersPage, setAvailableUsersPage] = useState(0);
  const [availableUsersTotal, setAvailableUsersTotal] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);
  const {busyKeys, runBusy} = useBusyKeys();
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [roleUser, setRoleUser] = useState<UserRow | null>(null);
  const [detailsUser, setDetailsUser] = useState<UserRow | null>(null);
  const [userToRemove, setUserToRemove] = useState<UserRow | null>(null);

  const load = useCallback(async () => {
    try {
      return toUsers((await getAdminGroupMembers(groupId)).data);
    } catch (error) {
      toast.error(t('messages.loadError'));
      throw error;
    }
  }, [groupId, t]);
  const {data, isInitialLoading, reload} = useReloadable(load, groupId);
  const members = data ?? NO_USERS;
  const memberKeys = stableKeys(members, userKey);
  const availableUserKeys = stableKeys(availableUsers, userKey);

  const loadAvailableUsers = useCallback(
    async (pageNumber: number) => {
      setAvailableUsersLoading(true);
      try {
        const res = await getAdminUsersNotInGroup({
          group_id: groupId,
          page_number: pageNumber,
          load_user_number: PAGE_SIZE
        });

        const normalizedUsers = toUsers(res.users);
        const safeTotal = Number.isFinite(res.total) ? Math.max(0, res.total) : 0;
        const safePage = Number.isFinite(res.page_number) ? Math.max(1, res.page_number) : 1;

        if (safePage > 1 && normalizedUsers.length === 0 && safeTotal > 0) {
          await loadAvailableUsers(safePage - 1);
          return;
        }

        setAvailableUsers(normalizedUsers);
        setAvailableUsersTotal(safeTotal);
        setAvailableUsersPage(safePage);
      } catch {
        toast.error(a('load_members_error'));
      } finally {
        setAvailableUsersLoading(false);
      }
    },
    [a, groupId]
  );

  useEffect(() => {
    if (!manageOpen) return;
    void loadAvailableUsers(1);
  }, [loadAvailableUsers, manageOpen]);

  const onAdd = (user: UserRow) =>
    runBusy([userKey(user)], async () => {
      try {
        await addUserToGroup(groupId, user.user_id);
        toast.success(a('add_member_success'));
        await Promise.all([reload(), loadAvailableUsers(availableUsersPage)]);
      } catch {
        toast.error(a('add_member_error'));
      }
    });

  const onRemove = (user: UserRow) =>
    runBusy([userKey(user)], async () => {
      try {
        await removeUserFromGroup(groupId, user.user_id);
        toast.success(a('remove_member_success'));
        await reload();
      } catch {
        toast.error(a('remove_member_error'));
      }
    });

  const onSetRole = async (roleId: string | null) => {
    if (!roleUser) return;
    await runBusy([userKey(roleUser)], async () => {
      try {
        await setGroupMemberRole({
          group_id: groupId,
          user_id: roleUser.user_id,
          current_group_role_id: roleUser.group_role_id ?? null,
          next_group_role_id: roleId
        });
        toast.success(a('set_role_success'));
        setRolePickerOpen(false);
        setRoleUser(null);
        await reload();
      } catch {
        toast.error(a('set_role_error'));
      }
    });
  };

  const openDetails = async (user: UserRow) => {
    setDetailsUser(user);
    try {
      const p = await getAdminUserProfile(user.user_id);
      const details = {
        ...user,
        full_name: String(p?.full_name ?? user.full_name),
        email: String(p?.email ?? user.email),
        username: String(p?.username ?? user.username)
      };
      // By now the window may be closed, or show someone else.
      setDetailsUser((shown) => (shown === user ? details : shown));
    } catch {
      // What the list knows about the user stays there.
    }
  };

  const roleNameOf = (user: UserRow) => user.group_role_name ?? a('no_role');

  const memberActions = (user: UserRow, isCard: boolean) => {
    const variant = isCard ? 'secondary' : 'ghost';
    return (
      <>
        {canManageRoles && (
          <Button
            className={isCard ? 'max-sm:col-span-2' : 'p-2'}
            variant={variant}
            onClick={() => {
              setRoleUser(user);
              setRolePickerOpen(true);
            }}
          >
            {a('set_role')}
          </Button>
        )}
        <Button className={isCard ? undefined : 'p-2'} variant={variant} onClick={() => void openDetails(user)}>
          {a('user_details')}
        </Button>
        <Button className={isCard ? undefined : 'p-2'} variant="danger" disabled={!canRemoveMember} onClick={() => setUserToRemove(user)}>
          {a('remove_member')}
        </Button>
      </>
    );
  };

  const memberColumns = [
    {key: 'full_name' as const, label: a('columns.full_name')},
    {key: 'email' as const, label: a('columns.email'), className: '[overflow-wrap:anywhere]'},
    {
      key: 'user_id' as const,
      label: a('columns.actions'),
      render: (_: unknown, row: UserRow) => <div className="flex gap-2">{memberActions(row, false)}</div>
    }
  ];

  const addColumns = [
    {key: 'full_name' as const, label: a('columns.full_name')},
    {key: 'email' as const, label: a('columns.email'), className: '[overflow-wrap:anywhere]'},
    {
      key: 'user_id' as const,
      label: a('columns.actions'),
      render: (_: unknown, row: UserRow) => (
        <Button className="p-2" disabled={!canAddMember} onClick={() => void onAdd(row)}>
          {a('add_member')}
        </Button>
      )
    }
  ];

  const isRowBusy = (row: UserRow) => busyKeys.has(userKey(row));

  if (isInitialLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  const noMembers = (
    <div className="flex flex-col items-center gap-3 px-4 py-10">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-active)] text-[var(--text-tertiary)]">
        <Users size={26} strokeWidth={1.5} />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-[var(--text-primary)]">{a('no_members')}</p>
        <p className="mt-1 text-xs text-[var(--text-tertiary)]">{a('no_members_hint')}</p>
      </div>
      {canAddMember && (
        <Button className="mt-1 px-4 py-2 text-sm" onClick={() => setManageOpen(true)}>
          + {a('add_member')}
        </Button>
      )}
    </div>
  );

  const noAvailableUsers = availableUsersLoading ? (
    <Skeleton className="h-10 w-full" />
  ) : (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <Users size={32} strokeWidth={1.25} className="text-[var(--text-tertiary)]" />
      <p className="text-sm font-medium text-[var(--text-primary)]">{a('no_available_users')}</p>
      <p className="text-xs text-[var(--text-tertiary)]">{a('no_available_users_hint')}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          className="p-2"
          onClick={() => {
            setManageOpen(true);
          }}
        >
          {a('manage_members')}
        </Button>
      </div>

      {/* ── Desktop: DataTable ── */}
      <div className="hidden lg:block">
        <DataTable columns={memberColumns} rows={members} rowKey={userKey} isRowBusy={isRowBusy} emptyState={noMembers} />
      </div>

      {/* ── Mobile/Tablet: Card list ── */}
      <ListMotion
        ids={memberKeys}
        className="space-y-3 lg:hidden"
        whenEmpty={<div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:hidden">{noMembers}</div>}
      >
        {members.map((user, index) => (
          <div
            key={memberKeys[index]}
            data-motion-id={memberKeys[index]}
            data-busy={isRowBusy(user) || undefined}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div className="flex items-start gap-3">
              <Person user={user}>
                <p className="mt-1.5 break-words text-xs text-[var(--text-secondary)]">
                  <span className="text-[var(--text-tertiary)]">{a('columns.role')}:</span> {roleNameOf(user)}
                </p>
              </Person>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex">
              {memberActions(user, true)}
            </div>
          </div>
        ))}
      </ListMotion>

      <Modal
        open={manageOpen}
        title={a('manage_members_title')}
        badge={a('members_count', {count: members.length})}
        onClose={() => setManageOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <div className="hidden md:block">
              <DataTable
                columns={addColumns}
                rows={availableUsers}
                rowKey={userKey}
                scope={String(availableUsersPage)}
                isRowBusy={isRowBusy}
                isReloading={availableUsersLoading}
                emptyState={noAvailableUsers}
              />
            </div>
            <ListMotion
              ids={availableUserKeys}
              scope={String(availableUsersPage)}
              aria-busy={availableUsersLoading}
              className="space-y-2 md:hidden"
              whenEmpty={<div className="md:hidden">{noAvailableUsers}</div>}
            >
              {availableUsers.map((user, index) => (
                <div
                  key={availableUserKeys[index]}
                  data-motion-id={availableUserKeys[index]}
                  data-busy={isRowBusy(user) || undefined}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3"
                >
                  <Person user={user} />
                  <Button
                    className="w-11 shrink-0 p-0"
                    aria-label={a('add_member')}
                    disabled={!canAddMember}
                    onClick={() => void onAdd(user)}
                  >
                    <UserPlus size={18} strokeWidth={1.75} />
                  </Button>
                </div>
              ))}
            </ListMotion>
          </div>
          {/* Pagination — Previous / page info centred / Next */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              className="px-2 py-1.5 text-sm sm:px-3"
              variant="ghost"
              disabled={availableUsersLoading || availableUsersPage <= 1}
              onClick={() => void loadAvailableUsers(availableUsersPage - 1)}
            >
              ← {a('members_prev')}
            </Button>
            <span className="text-center text-xs text-[var(--text-tertiary)]">
              {a('members_page', {page: Math.max(1, availableUsersPage)})} · {a('members_total', {total: availableUsersTotal})}
            </span>
            <Button
              className="px-2 py-1.5 text-sm sm:px-3"
              variant="ghost"
              disabled={availableUsersLoading || availableUsersPage * PAGE_SIZE >= availableUsersTotal}
              onClick={() => void loadAvailableUsers(availableUsersPage + 1)}
            >
              {a('members_next')} →
            </Button>
          </div>
        </div>
      </Modal>

      <GroupRolePickerModal
        open={rolePickerOpen}
        groupId={groupId}
        onClose={() => {
          setRolePickerOpen(false);
          setRoleUser(null);
        }}
        onSelect={onSetRole}
        memberName={roleUser?.full_name}
        currentRoleName={roleUser?.group_role_name}
      />

      {/* Only for reading, so the data are texts with their names, not the fields of a form. */}
      <Modal
        open={Boolean(detailsUser)}
        title={a('user_details_title')}
        onClose={() => setDetailsUser(null)}
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setDetailsUser(null)}>{a('close')}</Button>
          </div>
        }
      >
        {detailsUser && (
          <dl className="divide-y divide-[var(--border-hover)]">
            {[
              [a('columns.full_name'), detailsUser.full_name],
              [a('columns.email'), detailsUser.email],
              [a('columns.username'), detailsUser.username],
              [a('columns.role'), roleNameOf(detailsUser)]
            ].map(([label, value]) => (
              <div key={label} className="py-3 first:pt-0 last:pb-0 sm:flex sm:gap-4">
                <dt className="text-xs text-[var(--text-secondary)] sm:w-40 sm:shrink-0 sm:text-sm">{label}</dt>
                <dd className="mt-0.5 min-w-0 break-words text-sm text-[var(--text-primary)] sm:mt-0">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(userToRemove)}
        title={tm('remove_title')}
        message={tm('remove_confirm_message', {name: userToRemove?.full_name ?? ''})}
        confirmLabel={tm('remove_confirm_button')}
        onCancel={() => setUserToRemove(null)}
        onConfirm={() => userToRemove && void onRemove(userToRemove)}
      />
    </div>
  );
}
