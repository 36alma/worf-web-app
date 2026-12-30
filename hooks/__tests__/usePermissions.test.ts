// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {usePermissions} from '../usePermissions';

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const answer = (user: string, group = '{}', status = 200) =>
  fetchMock.mockImplementation(async (url) => new Response(url.includes('/group/') ? group : user, {status}));
const sent = () => fetchMock.mock.calls.map(([url, init]) => ({url, body: JSON.parse(init.body as string) as object, headers: init.headers as Record<string, string>}));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  for (const name of ['token', 'client_ip']) document.cookie = `${name}=; max-age=0`;
});

const render = async (options: Parameters<typeof usePermissions>[0]) => {
  const view = renderHook((props) => usePermissions(props), {initialProps: options});
  await waitFor(() => expect(view.result.current.isLoadingPermissions).toBe(false));
  return view;
};

describe('usePermissions', () => {
  it('keeps the permissions of the user and of the group apart', async () => {
    answer('{"data":{"user.read":true}}', '[{"group.task.read":"1","group.task.create":0,"group.x":"FALSE","group.y":"true","note":"x"}]');
    const {result} = await render({groupId: 'g'});
    expect(result.current.hasGlobalPermission('user.read')).toBe(true);
    expect(result.current.hasGroupPermission('user.read')).toBe(false);
    expect(result.current.groupPermissions).toEqual({'group.task.read': true, 'group.task.create': false, 'group.x': false, 'group.y': true});
    expect(sent().map(({url}) => url)).toEqual(['/api/proxy/v1/user/permission', '/api/proxy/v1/group/permission']);
    expect(sent()[1].body).toEqual({Bearer: '', group_id: 'g'});
  });

  it('does not ask for a group that is not there', async () => {
    answer('{"message":"{\\"user.read\\":true}"}');
    const {result} = await render({});
    expect(result.current).toMatchObject({globalPermissions: {'user.read': true}, groupPermissions: {}});
    expect(sent()).toHaveLength(1);
  });

  it('allows nothing when switched off', async () => {
    answer('{"user.read":true}');
    const {result, rerender} = await render({});
    rerender({enabled: false});
    expect(result.current).toMatchObject({globalPermissions: {}, isLoadingPermissions: false});
  });

  it.each([['', 200], ['no json', 200], ['"text"', 200], ['{"ok":true}', 200], ['{"user.read":true}', 403]])('allows nothing on %j (%i)', async (body, status) => {
    answer(body, '{}', status);
    const {result} = await render({});
    expect(result.current.globalPermissions).toEqual({});
  });

  it('allows nothing without a network', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const {result} = await render({});
    expect(result.current.hasGlobalPermission('user.read')).toBe(false);
  });

  it('sends the token and the address that the browser knows, the session first', async () => {
    answer('{}');
    document.cookie = 'token=cookie';
    document.cookie = 'client_ip=10.0.0.1';
    await render({});
    localStorage.setItem('token', 'stored');
    await render({});
    sessionStorage.setItem('token', 'session');
    sessionStorage.setItem('client_ip', '10.0.0.2');
    await render({});
    expect(sent().map(({body}) => body)).toEqual([{Bearer: 'cookie'}, {Bearer: 'stored'}, {Bearer: 'session'}]);
    expect(sent().map(({headers}) => headers['x-forwarded-for'])).toEqual(['10.0.0.1', '10.0.0.1', '10.0.0.2']);
  });
});
