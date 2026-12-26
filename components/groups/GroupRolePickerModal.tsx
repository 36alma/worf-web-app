'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { getGroupRoles } from '@/lib/api/groups';
import { hasPermissionRequirement } from '@/lib/permissions/access';
import { usePermissionStore } from '@/lib/store/permissionStore';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Skeleton from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils/cn';

interface Role {
  group_role_id?: string;
  id?: string;
  group_role_name?: string;
  name?: string;
  group_role_description?: string;
  description?: string;
}

interface GroupRolePickerModalProps {
  open: boolean;
  groupId: string;
  onClose: () => void;
  onSelect: (roleId: string | null) => Promise<void>;
  /** Whose role is being set. */
  memberName?: string;
  /** Its name and not its id: the ids are encrypted again for every response, so they never match. */
  currentRoleName?: string | null;
}

interface RoleOptionProps {
  name: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

/** One choice: a box of its own, in the accent colour when it is the selected one. */
function RoleOption({ name, description, selected, onSelect, className }: RoleOptionProps) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/50',
        selected ? 'border-accent bg-accent-subtle' : 'border-border-strong bg-surface-1 hover:bg-surface-active',
        className
      )}
    >
      <input type="radio" name="role" className="sr-only" checked={selected} onChange={onSelect} />
      <span
        aria-hidden
        className={cn(
          'flex size-[18px] shrink-0 items-center justify-center rounded-full border-2',
          selected ? 'border-accent' : 'border-fg-muted'
        )}
      >
        {selected && <span className="size-2 rounded-full bg-accent" />}
      </span>
      <span className="min-w-0 break-words">
        <span className="block text-sm font-medium text-fg">{name}</span>
        {description && <span className="mt-0.5 block text-xs text-fg-secondary">{description}</span>}
      </span>
    </label>
  );
}

export default function GroupRolePickerModal({
  open,
  groupId,
  onClose,
  onSelect,
  memberName,
  currentRoleName
}: GroupRolePickerModalProps) {
  const t = useTranslations('admin');
  const tr = useTranslations('group_detail.roles');
  const { systemPermissions, isSystemPermissionsLoaded } = usePermissionStore();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentRoleId, setCurrentRoleId] = useState<string | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManageRoles =
    isSystemPermissionsLoaded &&
    hasPermissionRequirement(systemPermissions, { anyOf: ['group.admin.role.management'] });

  useEffect(() => {
    if (!open || !groupId || !canManageRoles) {
      return;
    }

    const loadRoles = async () => {
      setLoading(true);
      try {
        const response = await getGroupRoles(groupId);
        
        // Parse roles - handle multiple response formats
        let rolesData: any[] = [];
        const res = response as any;
        if (Array.isArray(res?.data)) {
          rolesData = res.data;
        } else if (res?.data?.group_roles && Array.isArray(res.data.group_roles)) {
          rolesData = res.data.group_roles;
        } else if (res?.data?.roles && Array.isArray(res.data.roles)) {
          rolesData = res.data.roles;
        } else if (res?.data?.data && Array.isArray(res.data.data)) {
          rolesData = res.data.data;
        } else if (res?.group_roles && Array.isArray(res.group_roles)) {
          rolesData = res.group_roles;
        }

        const roleList: Role[] = Array.isArray(rolesData)
          ? rolesData
              .filter((role: any) => role?.group_role_id || role?.id)
              .map((role: any) => ({
                group_role_id: role.group_role_id ?? role.id,
                group_role_name: role.group_role_name ?? role.name,
                group_role_description: role.group_role_description ?? role.description
              }))
          : [];
        
        const roleId = roleList.find((role) => role.group_role_name === currentRoleName)?.group_role_id ?? null;
        setRoles(roleList);
        setCurrentRoleId(roleId);
        setSelectedRoleId(roleId);
      } catch (error) {
        toast.error(t('load_error'));
        setRoles([]);
      } finally {
        setLoading(false);
      }
    };

    loadRoles();
  }, [open, groupId, currentRoleName, t, canManageRoles]);

  if (!canManageRoles) {
    return null;
  }

  const handleSelect = async () => {
    if (selectedRoleId === currentRoleId) {
      onClose();
      return;
    }
    try {
      setSaving(true);
      await onSelect(selectedRoleId);
      onClose();
    } catch {
      toast.error(t('save_error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('set_role_title')}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button variant="primary" type="button" disabled={saving || loading || roles.length === 0} onClick={handleSelect}>
            {saving ? t('saving') : t('set_role')}
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : roles.length === 0 ? (
        <EmptyState>{tr('empty')}</EmptyState>
      ) : (
        <fieldset className="min-w-0 space-y-2.5">
          {memberName && <legend className="mb-3 break-words text-sm font-medium text-fg">{memberName}</legend>}
          <RoleOption
            name={t('no_role')}
            selected={selectedRoleId === null}
            onSelect={() => setSelectedRoleId(null)}
            className="border-dashed"
          />
          {roles.map((role) => {
            const roleId = role.group_role_id ?? '';
            return (
              <RoleOption
                key={roleId}
                name={role.group_role_name ?? roleId}
                description={role.group_role_description}
                selected={selectedRoleId === roleId}
                onSelect={() => setSelectedRoleId(roleId)}
              />
            );
          })}
        </fieldset>
      )}
    </Modal>
  );
}
