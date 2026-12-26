import { useCallback, useState, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { 
  Lock, 
  Calendar, 
  FileText, 
  CheckSquare, 
  Users, 
  Settings, 
  Vote, 
  ShieldPlus, 
  Edit2, 
  Trash2, 
  ChevronDown, 
  ChevronRight, 
  Search, 
  Check 
} from 'lucide-react';
import { useGroupPermission } from '@/components/providers/GroupPermissionContext';
import { 
  getGroupRolesNonAdmin, 
  createGroupRoleNonAdmin, 
  modifyGroupRoleNonAdmin, 
  deleteGroupRoleNonAdmin, 
  getAllPermissionsNonAdmin, 
  setFixedRolePermissionsNonAdmin 
} from '@/lib/api/groups';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import SideSheet from '@/components/ui/SideSheet';
import FieldError from '@/components/ui/FieldError';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useFieldValidation} from '@/hooks/useFieldValidation';
import {useReloadable} from '@/hooks/useReloadable';
import {stableKeys} from '@/lib/utils/stableKeys';
import {requiredText, optionalText} from '@/lib/validation';
import toast from 'react-hot-toast';

// Categorize permissions by their names
const categorizePermissions = (permissions: any[]) => {
  const categories: Record<string, { icon: any, perms: any[] }> = {
    'roles': { icon: Lock, perms: [] },
    'calendar': { icon: Calendar, perms: [] },
    'posts': { icon: FileText, perms: [] },
    'tasks': { icon: CheckSquare, perms: [] },
    'polls': { icon: Vote, perms: [] },
    'members': { icon: Users, perms: [] },
    'other': { icon: Settings, perms: [] }
  };

  permissions.forEach((permission) => {
    const name = (permission.group_permission_name || permission.name || '').toLowerCase();
    if (name.includes('role')) {
      categories['roles'].perms.push(permission);
    } else if (name.includes('calendar') || name.includes('event')) {
      categories['calendar'].perms.push(permission);
    } else if (name.includes('post')) {
      categories['posts'].perms.push(permission);
    } else if (name.includes('task')) {
      categories['tasks'].perms.push(permission);
    } else if (name.includes('poll')) {
      categories['polls'].perms.push(permission);
    } else if (name.includes('user') || name.includes('member') || name.includes('group')) {
      categories['members'].perms.push(permission);
    } else {
      categories['other'].perms.push(permission);
    }
  });

  return Object.entries(categories)
    .filter(([, cat]) => cat.perms.length > 0)
    .map(([key, cat]) => ({
      key,
      icon: cat.icon,
      permissions: cat.perms
    }));
};

const NO_ROLES: any[] = [];

const roleKey = (role: any): string => role.group_role_name || role.name;

export function GroupRolesTab() {
  const t = useTranslations('group_detail.roles');
  const { groupId, hasPermission } = useGroupPermission();

  // Modal: Create & Edit
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [actingRole, setActingRole] = useState<any | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [isSubmittingRole, setIsSubmittingRole] = useState(false);
  const roleSchemas = useMemo(() => ({name: requiredText(150), description: optionalText(1000)}), []);
  const roleV = useFieldValidation(roleSchemas);

  // Delete
  const [roleToDelete, setRoleToDelete] = useState<any | null>(null);
  const { busyKeys, runBusy } = useBusyKeys();

  // Permissions Settings Sheet
  const [isPermsSheetOpen, setIsPermsSheetOpen] = useState(false);
  const [roleForPerms, setRoleForPerms] = useState<any | null>(null);
  const [allPerms, setAllPerms] = useState<any[]>([]);
  const [selectedPermIds, setSelectedPermIds] = useState<Set<string>>(new Set());
  const [isLoadingPerms, setIsLoadingPerms] = useState(false);
  const [isSavingPerms, setIsSavingPerms] = useState(false);
  
  // Search and Categories
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(['roles', 'tasks']));

  const canGetRoles = hasPermission('group.role.get');
  const canCreate = hasPermission('group.role.create');
  const canModify = hasPermission('group.role.modify');
  const canDelete = hasPermission('group.role.delete');
  const canGetPerms = hasPermission('group.permission.get.all');
  const canSetPerms = hasPermission('group.role.permission.set.fixed');

  const loadRoles = useCallback(async (): Promise<any[]> => {
    if (!canGetRoles) return NO_ROLES;
    try {
      const res = await getGroupRolesNonAdmin(groupId);
      return Array.isArray(res.data)
        ? res.data
        : res.data?.group_roles || res.data?.roles || res.data?.data || [];
    } catch (err) {
      console.error('Failed to fetch roles', err);
      toast.error(t('error'));
      throw err;
    }
  }, [groupId, canGetRoles, t]);
  const { data, isInitialLoading, reload } = useReloadable(loadRoles, `${groupId}|${canGetRoles}`);
  const roles = data ?? NO_ROLES;
  const roleKeys = stableKeys(roles, roleKey);

  // Load permissions when sheet opens
  const fetchAllPermissions = async () => {
    if (!canGetPerms) return;
    try {
      setIsLoadingPerms(true);
      const res = await getAllPermissionsNonAdmin(groupId);
      const permsData = Array.isArray(res.data) ? res.data : res.data?.group_permissions || res.data?.permissions || res.data?.data || [];
      setAllPerms(permsData);
    } catch (err) {
      console.error('Failed to fetch permissions', err);
    } finally {
      setIsLoadingPerms(false);
    }
  };

  const openCreateModal = () => {
    setActingRole(null);
    setRoleName('');
    setRoleDesc('');
    setIsRoleModalOpen(true);
  };

  const openEditModal = (role: any) => {
    setActingRole(role);
    setRoleName(role.group_role_name || role.name || '');
    setRoleDesc(role.group_role_description || role.description || '');
    setIsRoleModalOpen(true);
  };

  const openPermissionsSheet = (role: any) => {
    setRoleForPerms(role);
    const activeIds = new Set<string>();
    const rolePermArray = role.group_permissions || role.permissions || [];
    rolePermArray.forEach((p: any) => {
      const pId = typeof p === 'string' ? p : p.group_permission_id || p.id;
      if (pId) activeIds.add(pId);
    });
    setSelectedPermIds(activeIds);
    setSearchQuery('');
    setIsPermsSheetOpen(true);
    if (allPerms.length === 0) fetchAllPermissions();
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleV.validateAll({name: roleName, description: roleDesc})) return;

    try {
      setIsSubmittingRole(true);
      if (actingRole) {
        await modifyGroupRoleNonAdmin({
          group_id: groupId,
          role_id: actingRole.group_role_id || actingRole.id,
          name: roleName.trim(),
          description: roleDesc.trim() || undefined
        });
        toast.success(t('success_modify'));
      } else {
        await createGroupRoleNonAdmin({
          group_id: groupId,
          name: roleName.trim(),
          description: roleDesc.trim() || undefined
        });
        toast.success(t('success_create'));
      }
      setIsRoleModalOpen(false);
      await reload();
    } catch (err) {
      console.error(err);
      toast.error(t('error'));
    } finally {
      setIsSubmittingRole(false);
    }
  };

  const handleDeleteRole = () =>
    roleToDelete &&
    runBusy([roleKey(roleToDelete)], async () => {
      try {
        await deleteGroupRoleNonAdmin(groupId, roleToDelete.group_role_id || roleToDelete.id);
        toast.success(t('success_delete'));
        await reload();
      } catch (err) {
        console.error(err);
        toast.error(t('error'));
      }
    });

  const togglePermission = (permId: string, checked: boolean) => {
    const next = new Set(selectedPermIds);
    if (checked) next.add(permId);
    else next.delete(permId);
    setSelectedPermIds(next);
  };

  const toggleCategory = (categoryKey: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryKey)) next.delete(categoryKey);
      else next.add(categoryKey);
      return next;
    });
  };

  const handleSavePermissions = async () => {
    if (!roleForPerms) return;
    try {
      setIsSavingPerms(true);
      await setFixedRolePermissionsNonAdmin({
        group_id: groupId,
        group_role_id: roleForPerms.group_role_id || roleForPerms.id,
        permission_ids: Array.from(selectedPermIds)
      });
      toast.success(t('success_perms'));
      setIsPermsSheetOpen(false);
      await reload();
    } catch (err) {
      console.error(err);
      toast.error(t('error'));
    } finally {
      setIsSavingPerms(false);
    }
  };

  const filteredPermissions = useMemo(() => {
    if (!searchQuery) return allPerms;
    const q = searchQuery.toLowerCase();
    return allPerms.filter(p => 
      (p.group_permission_name || p.name || '').toLowerCase().includes(q) ||
      (p.group_permission_description || p.description || '').toLowerCase().includes(q)
    );
  }, [allPerms, searchQuery]);

  const categorizedPermissions = useMemo(
    () => categorizePermissions(filteredPermissions),
    [filteredPermissions]
  );

  if (!canGetRoles) return null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium text-white mb-1">{t('title')}</h2>
          <p className="text-sm text-fg-secondary">{t('description')}</p>
        </div>
        {canCreate && (
          <Button 
            onClick={openCreateModal} 
            startIcon={<ShieldPlus size={16} />} 
            className="bg-accent hover:bg-accent-hover text-white border-none"
          >
            {t('add_button')}
          </Button>
        )}
      </div>

      {/* Another key once loaded: the roles that were there already are not new. */}
      <ListMotion
        key={isInitialLoading ? 'loading' : 'roles'}
        ids={roleKeys}
        className="overflow-hidden rounded-xl border border-border bg-surface-input"
      >
        {/* Below `xl` there is no room for the columns: the description is under the name instead. */}
        <table className="min-w-full text-left text-sm max-xl:block">
          <thead className="border-b border-border bg-surface-2 max-xl:hidden">
            <tr>
              <th className="px-6 py-4 font-medium text-fg-secondary">{t('table_name')}</th>
              <th className="px-6 py-4 font-medium text-fg-secondary">{t('table_desc')}</th>
              {(canModify || canDelete || canSetPerms) && <th className="px-6 py-4 text-right">{t('table_actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 max-xl:block">
            {isInitialLoading ? (
              <tr className="max-xl:block">
                <td colSpan={3} className="px-6 py-12 text-center text-fg-muted max-xl:block">
                  <div className="flex justify-center items-center gap-2">
                    <div className="w-4 h-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
                    {t('loading')}
                  </div>
                </td>
              </tr>
            ) : roles.length === 0 ? (
              <tr className="max-xl:block">
                <td colSpan={3} className="px-6 py-12 text-center text-fg-muted max-xl:block">
                  {t('empty')}
                </td>
              </tr>
            ) : (
              roles.map((role, i) => (
                <tr
                  key={roleKeys[i]}
                  data-motion-id={roleKeys[i]}
                  data-busy={busyKeys.has(roleKey(role)) || undefined}
                  className="hover:bg-surface-hover transition-colors max-xl:grid max-xl:grid-cols-1 max-xl:gap-x-3 max-xl:p-4 sm:max-xl:grid-cols-[minmax(0,1fr)_auto]">
                  <td className="break-words px-6 py-4 text-white font-medium max-xl:min-w-0 max-xl:p-0">
                    {role.group_role_name || role.name}
                  </td>
                  <td className="break-words px-6 py-4 text-fg-secondary max-xl:min-w-0 max-xl:p-0 max-xl:pt-1 sm:max-xl:col-start-1">
                    {role.group_role_description || role.description || <span className="max-xl:hidden">-</span>}
                  </td>
                  {(canModify || canDelete || canSetPerms) && (
                    <td className="px-6 py-4 text-right max-xl:p-0 max-xl:pt-2 sm:max-xl:col-start-2 sm:max-xl:row-span-2 sm:max-xl:row-start-1 sm:max-xl:self-center sm:max-xl:pt-0">
                      <div className="flex items-center justify-end gap-1">
                        {canSetPerms && (
                          <button
                            onClick={() => openPermissionsSheet(role)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-surface-2 hover:text-fg transition-colors"
                            title={t('permissions_title_hint')}
                          >
                            <Settings size={18} strokeWidth={1.75} />
                          </button>
                        )}
                        {canModify && (
                          <button
                            onClick={() => openEditModal(role)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-surface-2 hover:text-fg transition-colors"
                            title={t('edit_title')}
                          >
                            <Edit2 size={18} strokeWidth={1.75} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setRoleToDelete(role)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-danger-bg hover:text-danger transition-colors"
                            title={t('delete_title')}
                          >
                            <Trash2 size={18} strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </ListMotion>

      {(canCreate || canModify) && (
        <Modal
          open={isRoleModalOpen}
          title={actingRole ? t('edit_title') : t('create_title')}
          onClose={() => setIsRoleModalOpen(false)}
        >
          <form onSubmit={handleSaveRole} className="space-y-5">
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="roleName" className="text-sm font-medium text-fg-secondary">{t('name_label')}</label>
                <input
                  id="roleName"
                  autoFocus
                  type="text"
                  value={roleName}
                  onChange={(e) => {
                    setRoleName(e.target.value);
                    roleV.clearError('name');
                  }}
                  onBlur={(e) => roleV.validateField('name', e.target.value)}
                  placeholder={t('name_placeholder')}
                  required
                  className="w-full bg-surface-input border border-border rounded-lg px-4 py-2.5 text-fg placeholder:text-fg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:border-border-focus transition-all"
                />
                <FieldError messages={roleV.errors.name} />
              </div>
              <div className="space-y-2">
                <label htmlFor="roleDesc" className="text-sm font-medium text-fg-secondary">{t('desc_label')}</label>
                <input
                  id="roleDesc"
                  type="text"
                  value={roleDesc}
                  onChange={(e) => {
                    setRoleDesc(e.target.value);
                    roleV.clearError('description');
                  }}
                  onBlur={(e) => roleV.validateField('description', e.target.value)}
                  placeholder={t('desc_placeholder')}
                  className="w-full bg-surface-input border border-border rounded-lg px-4 py-2.5 text-fg placeholder:text-fg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:border-border-focus transition-all"
                />
                <FieldError messages={roleV.errors.description} />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button 
                type="button" 
                variant="secondary" 
                className="bg-surface-2 hover:bg-surface-2 border-border text-white" 
                onClick={() => setIsRoleModalOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button 
                type="submit" 
                className="bg-accent hover:bg-accent-hover text-white border-none disabled:opacity-50" 
                disabled={!roleName.trim() || isSubmittingRole}
              >
                {isSubmittingRole ? t('saving') : t('save_button')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canDelete && (
        <ConfirmDialog
          open={!!roleToDelete}
          title={t('delete_title')}
          message={t('delete_confirm', { name: roleToDelete?.group_role_name || roleToDelete?.name })}
          cancelLabel={t('cancel')}
          confirmLabel={t('delete_button')}
          onCancel={() => setRoleToDelete(null)}
          onConfirm={() => void handleDeleteRole()}
        />
      )}

      {canSetPerms && (
        <SideSheet
          open={isPermsSheetOpen}
          title={t('permissions_title', { name: roleForPerms?.group_role_name || roleForPerms?.name })}
          onClose={() => setIsPermsSheetOpen(false)}
          footer={
            <Button
              onClick={handleSavePermissions}
              className="w-full justify-center p-3 bg-accent hover:bg-accent-hover text-white border-none disabled:opacity-50"
              disabled={isLoadingPerms || isSavingPerms}
            >
              {isSavingPerms ? t('permissions_saving') : t('permissions_save')}
            </Button>
          }
        >
          <div className="relative mb-4">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
            <input
              type="text"
              placeholder={t('permissions_search')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface-input border border-border rounded-lg pl-10 pr-4 py-2 text-sm text-fg placeholder:text-fg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 transition-all"
            />
          </div>

          {isLoadingPerms ? (
            <div className="py-10 text-center text-fg-muted flex flex-col items-center justify-center gap-3">
              <div className="w-6 h-6 rounded-full border-2 border-accent border-t-transparent animate-spin" />
              {t('loading')}
            </div>
          ) : categorizedPermissions.length === 0 ? (
            <div className="py-10 text-center text-fg-muted">{t('permissions_none')}</div>
          ) : (
            <div className="space-y-4 mt-2">
              {categorizedPermissions.map((category) => {
                const isExpanded = expandedCategories.has(category.key);
                const CategoryIcon = category.icon;
                const selectedInCat = category.permissions.filter(p => selectedPermIds.has(p.group_permission_id || p.id)).length;

                return (
                  <div key={category.key} className="border border-border rounded-xl overflow-hidden bg-surface-2">
                    <button
                      onClick={() => toggleCategory(category.key)}
                      className="w-full flex items-center justify-between p-4 hover:bg-surface-hover transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        <CategoryIcon size={18} className="text-accent" />
                        <span className="font-medium text-sm text-white">{t(`categories.${category.key}` as any)}</span>
                      </div>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface-2 text-fg-secondary">
                        {selectedInCat}/{category.permissions.length}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="p-3 space-y-2 border-t border-border bg-surface-input/50">
                        {category.permissions.map((perm) => {
                          const permId = perm.group_permission_id || perm.id || perm.name;
                          const isChecked = selectedPermIds.has(permId);
                          return (
                            <button
                              key={permId}
                              onClick={() => togglePermission(permId, !isChecked)}
                              className={`w-full flex items-start justify-between p-3 rounded-lg border transition-all ${
                                isChecked 
                                  ? 'border-accent/50 bg-accent/5' 
                                  : 'border-border bg-surface-input/30 hover:border-border'
                              }`}
                            >
                              <div className="flex min-w-0 flex-col break-words text-left pr-4">
                                <span className={`text-xs font-medium ${isChecked ? 'text-accent' : 'text-white'}`}>
                                  {perm.group_permission_name || perm.label || perm.name}
                                </span>
                                {(perm.group_permission_description || perm.description) && (
                                  <span className="text-[10px] text-fg-muted mt-1 line-clamp-2">
                                    {perm.group_permission_description || perm.description}
                                  </span>
                                )}
                              </div>
                              <div className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                isChecked ? 'bg-accent border-accent' : 'border-border-strong'
                              }`}>
                                {isChecked && <Check size={10} className="text-white font-medium" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SideSheet>
      )}
    </div>
  );
}
