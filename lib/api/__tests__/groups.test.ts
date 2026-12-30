import {beforeEach, describe, expect, it, vi} from 'vitest';
import {itPassesOn, itSends} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as groups from '../groups';

describe('groups', () => {
  itPassesOn(client, groups, {
    createGroup: '/v1/group/create',
    modifyGroupBase: '/v1/group/modifygroupbase',
    addGroupMemberRole: '/v1/group/admin/member/role/add',
    modifyGroupMemberRole: '/v1/group/admin/member/role/modify',
    removeGroupMemberRole: '/v1/group/admin/member/role/remove',
    addGroupMemberRoleNonAdmin: '/v1/group/member/role/add',
    modifyGroupMemberRoleNonAdmin: '/v1/group/member/role/modify',
    removeGroupMemberRoleNonAdmin: '/v1/group/member/role/remove'
  });

  itSends(client, [
    ['getUserGroups', () => groups.getUserGroups(), ['post', '/v1/group/getusergroups', {}]],
    ['getAllGroups', () => groups.getAllGroups(), ['post', '/v1/group/getgroups', {}]],
    ['deleteGroup', () => groups.deleteGroup('g'), ['post', '/v1/group/delete', {group_id: 'g'}]],
    ['getGroup', () => groups.getGroup('g'), ['post', '/v1/group/getgroup', {group_id: 'g'}]],
    ['getAdminGroupMembers', () => groups.getAdminGroupMembers('g'), ['post', '/v1/group/admin/getusers', {group_id: 'g'}]],
    ['getGroupMembers', () => groups.getGroupMembers('g'), ['post', '/v1/group/getusers', {group_id: 'g'}]],
    ['addUserToGroup', () => groups.addUserToGroup('g', 'u'), ['post', '/v1/group/create/add/usertogroup', {group_id: 'g', user_id: 'u'}]],
    ['removeUserFromGroup', () => groups.removeUserFromGroup('g', 'u'), ['post', '/v1/group/delete/remove/userfromgroup', {group_id: 'g', user_id: 'u'}]],
    ['getGroupRoles by id', () => groups.getGroupRoles('g'), ['post', '/v1/group/admin/role/get', {group_id: 'g'}]],
    ['getGroupRoles of one role', () => groups.getGroupRoles({group_id: 'g', group_role_id: 'r'}), ['post', '/v1/group/admin/role/get', {group_id: 'g', group_role_id: 'r'}]],
    ['getGroupRolesNonAdmin', () => groups.getGroupRolesNonAdmin('g'), ['post', '/v1/group/role/get', {group_id: 'g'}]],
    ['getGroupRolesNonAdmin of one role', () => groups.getGroupRolesNonAdmin('g', 'r'), ['post', '/v1/group/role/get', {group_id: 'g', group_role_id: 'r'}]],
    ['deleteGroupRole', () => groups.deleteGroupRole('g', 'r'), ['post', '/v1/group/admin/role/delete', {group_id: 'g', group_role_id: 'r'}]],
    ['deleteGroupRoleNonAdmin', () => groups.deleteGroupRoleNonAdmin('g', 'r'), ['post', '/v1/group/role/delete', {group_id: 'g', group_role_id: 'r'}]],
    ['getAllPermissions', () => groups.getAllPermissions(), ['post', '/v1/group/admin/permission/get/all', {}]],
    ['getAllPermissions of a group', () => groups.getAllPermissions('g'), ['post', '/v1/group/admin/permission/get/all', {group_id: 'g'}]],
    ['getAllPermissionsNonAdmin', () => groups.getAllPermissionsNonAdmin('g'), ['post', '/v1/group/permission/get/all', {group_id: 'g'}]],
    ['getAllUsersPre', () => groups.getAllUsersPre(), ['get', '/v1/user/prealluser', {params: {limit: 200}}]]
  ]);
});

describe.each([
  ['admin', '/v1/group/admin/role', groups.createGroupRole, groups.modifyGroupRole, groups.setFixedRolePermissions],
  ['group manager', '/v1/group/role', groups.createGroupRoleNonAdmin, groups.modifyGroupRoleNonAdmin, groups.setFixedRolePermissionsNonAdmin]
] as const)('roles as %s', (_name, path, create, modify, setPermissions) => {
  itSends(client, [
    ['create', () => create({group_id: 'g', name: 'n'}), ['post', `${path}/create`, {group_id: 'g', group_role_name: 'n'}]],
    ['create with a description', () => create({group_id: 'g', name: 'n', description: 'd'}), ['post', `${path}/create`, {group_id: 'g', group_role_name: 'n', group_role_description: 'd'}]],
    ['modify', () => modify({group_id: 'g', role_id: 'r', name: 'n', description: 'd'}), ['post', `${path}/modify`, {group_id: 'g', group_role_id: 'r', group_role_name: 'n', group_role_description: 'd'}]],
    ['modify nothing', () => modify({group_id: 'g', role_id: 'r'}), ['post', `${path}/modify`, {group_id: 'g', group_role_id: 'r'}]],
    ['set the permissions', () => setPermissions({group_id: 'g', group_role_id: 'r', permission_ids: ['p']}), ['post', `${path}/permission/set/fixed`, {group_id: 'g', group_role_id: 'r', group_permission_ids: ['p']}]]
  ]);
});

describe.each([
  ['admin', '/v1/group/admin/member/role', groups.setGroupMemberRole],
  ['group manager', '/v1/group/member/role', groups.setGroupMemberRoleNonAdmin]
] as const)('the role of a member as %s', (_name, path, setRole) => {
  const member = {group_id: 'g', user_id: 'u'};
  beforeEach(() => client.post.mockReset());

  itSends(client, [
    ['is added when there was none', () => setRole({...member, next_group_role_id: 'new'}), ['post', `${path}/add`, {...member, group_role_id: 'new'}]],
    ['is replaced', () => setRole({...member, current_group_role_id: 'old', next_group_role_id: 'new'}), ['post', `${path}/modify`, {...member, group_role_id: 'new'}]],
    ['is taken away', () => setRole({...member, current_group_role_id: 'old', next_group_role_id: null}), ['post', `${path}/remove`, {...member, group_role_id: 'old'}]]
  ]);

  it('needs no request when there is none before and after', async () => {
    await setRole(member);
    expect(client.post).not.toHaveBeenCalled();
  });
});

describe('assignRoleToGroupMember', () => {
  itSends(client, [
    ['adds the role', () => groups.assignRoleToGroupMember({group_id: 'g', user_id: 'u', group_role_id: 'r'}), ['post', '/v1/group/admin/member/role/add', {group_id: 'g', user_id: 'u', group_role_id: 'r'}]]
  ]);
});
