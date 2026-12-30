import {describe, expect, it, vi} from 'vitest';
import {itPassesOn, itSends} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as admin from '../admin';
import * as oauth from '../oauth-admin';
import * as palette from '../palette';
import * as search from '../search';
import * as user from '../user';

const users = [{user_id: 'u1'}];

describe('getAdminUsers', () => {
  itSends(client, [
    ['asks for 200 users', () => admin.getAdminUsers(), ['get', '/v1/user/prealluser', {params: {limit: 200}}]],
    ['asks for one user', () => admin.getAdminUsers('u1', 1), ['get', '/v1/user/prealluser', {params: {limit: 1, user_id: 'u1'}}]]
  ]);

  it.each([
    ['message', {message: users}],
    ['message.users', {message: {users}}],
    ['the answer itself', users],
    ['users', {users}]
  ])('finds the list in %s', async (_name, data) => {
    client.get.mockResolvedValue({data});
    await expect(admin.getAdminUsers()).resolves.toEqual(users);
  });

  it('gives an answer without a list as it came, and passes a failure on', async () => {
    client.get.mockResolvedValue({data: {message: 'nobody'}});
    await expect(admin.getAdminUsers()).resolves.toEqual({message: 'nobody'});
    client.get.mockRejectedValue(new Error('403'));
    await expect(admin.getAdminUsers()).rejects.toThrow('403');
  });
});

describe('getAdminUserProfile', () => {
  it.each([
    ['wrapped', {message: {user_id: 'u1'}}, {user_id: 'u1'}],
    ['bare', {user_id: 'u1'}, {user_id: 'u1'}],
    ['empty', null, null]
  ])('reads a %s answer', async (_name, data, profile) => {
    client.get.mockResolvedValue({data});
    await expect(admin.getAdminUserProfile('u1')).resolves.toEqual(profile);
    expect(client.get).toHaveBeenLastCalledWith('/v1/user/admin/editprofile', {params: {user_id: 'u1'}});
  });
  it('passes a failure on', async () => {
    client.get.mockRejectedValue(new Error('404'));
    await expect(admin.getAdminUserProfile('u1')).rejects.toThrow('404');
  });
});

describe('admin', () => {
  itPassesOn(client, admin, {
    updateAdminUserProfile: '/v1/user/admin/editprofile',
    createAdminUser: '/v1/user/admin/create',
    getAdminUsersNotInGroup: '/v1/group/admin/getusers/notingroup'
  });
  itSends(client, [
    ['deleteAdminUser', () => admin.deleteAdminUser('u'), ['post', '/v1/user/admin/delete', {user_id: 'u'}]],
    ['getAllSystemRoles', () => admin.getAllSystemRoles(), ['get', '/v1/role/allroles']],
    ['getAdminGroupMembers', () => admin.getAdminGroupMembers('g'), ['post', '/v1/group/admin/getusers', {group_id: 'g'}]]
  ]);
  it('takes the page of users out of the answer', async () => {
    client.post.mockResolvedValue({data: {users}});
    await expect(admin.getAdminUsersNotInGroup({group_id: 'g'})).resolves.toEqual({users});
    client.post.mockResolvedValue({users} as never);
    await expect(admin.getAdminUsersNotInGroup({group_id: 'g'})).resolves.toEqual({users});
  });
});

describe('OAuth clients', () => {
  itSends(client, [
    ['listOAuthClients', () => oauth.listOAuthClients(20, 10, true), ['get', '/v1/oauth/admin/clients', {params: {offset: 20, limit: 10, include_revoked: true}}]],
    ['revokeOAuthClient', () => oauth.revokeOAuthClient('c'), ['post', '/v1/oauth/admin/clients/revoke', {client_id: 'c'}]],
    ['denyCimdClient', () => oauth.denyCimdClient('https://c'), ['post', '/v1/oauth/admin/cimd-clients/deny', {client_id_url: 'https://c'}]],
    ['undenyCimdClient', () => oauth.undenyCimdClient('https://c'), ['post', '/v1/oauth/admin/cimd-clients/undeny', {client_id_url: 'https://c'}]]
  ]);
  it('gives the page itself', async () => {
    const page = {items: [], total: 0, offset: 0, limit: 10};
    client.get.mockResolvedValue({data: page});
    await expect(oauth.listOAuthClients(0, 10, false)).resolves.toBe(page);
  });
});

describe('user, search and palette', () => {
  const {signal} = new AbortController();
  itPassesOn(client, user, {updateCurrentUserProfile: '/v1/user/editprofile'});
  itSends(client, [
    ['getCurrentUserProfile', () => user.getCurrentUserProfile(), ['get', '/v1/user/editprofile']],
    ['searchAll', () => search.searchAll({query: 'a'}, signal), ['post', '/v1/search', {query: 'a'}, {signal}]],
    ['findSimilar', () => search.findSimilar({type: 'task', id: 't'}, signal), ['post', '/v1/search/similar', {type: 'task', id: 't'}, {signal}]],
    ['listPaletteCommands', () => palette.listPaletteCommands('g'), ['post', '/v1/palette/list-commands', {group_id: 'g'}]]
  ]);
  it('knows its own commands', () => {
    expect(palette.COMMAND_NAMES.every(palette.isCommandName)).toBe(true);
    expect([palette.isCommandName('sprint'), palette.isCommandName(null)]).toEqual([false, false]);
  });
});
