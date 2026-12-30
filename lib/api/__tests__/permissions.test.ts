import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import {getGroupPermissions, getUserPermissions} from '../permissions';

const read = async (data: unknown) => {
  client.get.mockResolvedValue({data});
  return getUserPermissions();
};

describe('getUserPermissions', () => {
  it.each([
    ['a map', {'a.b': true, 'a.c': false}, {'a.b': true, 'a.c': false}],
    ['numbers and texts', {'a.b': 1, 'a.c': '0', 'a.d': ' TRUE ', 'a.e': 'false', 'a.f': '1'}, {'a.b': true, 'a.c': false, 'a.d': true, 'a.e': false, 'a.f': true}],
    ['a wrapped map', {status: 'ok', data: {permissions: {'a.b': true}}}, {'a.b': true}],
    ['a map in a list', [{'a.b': true}], {'a.b': true}],
    ['JSON as text', '{"message":"{\\"a.b\\":true}"}', {'a.b': true}],
    ['a map with something else in it', {'a.b': true, note: 'x'}, {'a.b': true}]
  ])('reads %s', async (_name, data, permissions) => {
    await expect(read(data)).resolves.toEqual(permissions);
  });

  it.each([null, '', 'not json', {}, {message: 'nope'}, []])('grants nothing on %j', async (data) => {
    await expect(read(data)).resolves.toEqual({});
  });
});

describe('getGroupPermissions', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('decodes an id that comes from an address', async () => {
    client.post.mockResolvedValue({data: {'group.task.read': true}});
    await expect(getGroupPermissions('abc%3D')).resolves.toEqual({'group.task.read': true});
    expect(client.post).toHaveBeenCalledWith('/v1/group/permission', {group_id: 'abc='});
  });

  it('passes a failure on, so that it is not taken for "no permissions"', async () => {
    client.post.mockRejectedValue(new Error('500'));
    await expect(getGroupPermissions('g')).rejects.toThrow('500');
  });
});
