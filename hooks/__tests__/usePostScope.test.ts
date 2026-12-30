// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {useAuthStore} from '@/lib/store/authStore';
import {usePermissionStore} from '@/lib/store/permissionStore';
import {usePostScope} from '../usePostScope';

const getGroupPermissions = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/permissions', () => ({getGroupPermissions}));

beforeEach(() => {
  getGroupPermissions.mockReset();
  usePermissionStore.getState().clearPermissions();
  useAuthStore.setState({user: {user_id: 'me'} as never});
});
afterEach(cleanup);

it('uses the permissions of the user on the global feed', () => {
  usePermissionStore.getState().setSystemPermissions({'post.create.global': true});
  const {result} = renderHook(() => usePostScope(''));
  expect(result.current).toMatchObject({isGroup: false, groupId: undefined, loaded: true, currentUserId: 'me'});
  expect([result.current.can('create'), result.current.can('pin')]).toEqual([true, false]);
  expect(getGroupPermissions).not.toHaveBeenCalled();
});

it('loads the permissions of a group once', async () => {
  getGroupPermissions.mockResolvedValue({'group.post.create': true});
  const {result} = renderHook(() => usePostScope('g'));
  expect(result.current).toMatchObject({loaded: false, permissions: {}});
  await waitFor(() => expect(result.current.loaded).toBe(true));
  expect(result.current.can('create')).toBe(true);
  renderHook(() => usePostScope('g'));
  expect(getGroupPermissions.mock.calls).toEqual([['g']]);
});

it('allows nothing after a failure, and does not ask again and again', async () => {
  getGroupPermissions.mockRejectedValue(new Error('500'));
  const {result} = renderHook(() => usePostScope('g'));
  await waitFor(() => expect(result.current.loaded).toBe(true));
  expect(result.current.can('create')).toBe(false);
  expect(getGroupPermissions).toHaveBeenCalledTimes(1);
});

it('gives the tools of the author to the author and to those who may change the posts of others', () => {
  const {result} = renderHook(() => usePostScope(''));
  const post = (authorId: string, isAuthorView = false) => ({authorId, isAuthorView});
  expect([post('me'), post('other', true), post('other')].map(result.current.canSeeAuthorTools)).toEqual([true, true, false]);
  usePermissionStore.getState().setSystemPermissions({'post.modify.other.global': true});
  const {result: moderator} = renderHook(() => usePostScope(''));
  expect(moderator.current.canSeeAuthorTools(post('other'))).toBe(true);
  expect(moderator.current.isAuthor(post('other'))).toBe(false);
});

it('takes nobody for the author while nobody is signed in', () => {
  useAuthStore.setState({user: null});
  const {result} = renderHook(() => usePostScope(''));
  expect(result.current.isAuthor({authorId: '', isAuthorView: false})).toBe(false);
});
