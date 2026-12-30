// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {useCalendarPermissions} from '../useCalendarPermissions';

const worfFetch = vi.hoisted(() => vi.fn());
vi.mock('../../utils/worfCalendarClient', () => ({worfFetch}));
afterEach(cleanup);

const render = () => renderHook(() => useCalendarPermissions({groupId: 'g', locale: 'hu'}));

it('allows what the permissions of the group say, not those of the user', async () => {
  worfFetch.mockImplementation(async ({path}: {path: string}) =>
    path === '/v1/user/permission'
      ? {'group.calendar.write': true}
      : {'group.calendar.read': true, 'group.calendar.event.rsvp': 1, 'group.calendar.event.invite': false}
  );
  const {result} = render();
  expect(result.current).toMatchObject({isLoading: true, canRead: false});
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current).toMatchObject({
    canRead: true, canRsvp: true, canInvite: false, canManageCalendars: false, canManageEvents: false,
    canReadAttendance: false, canMarkAttendance: false, userPermissions: {'group.calendar.write': true}
  });
  expect(worfFetch).toHaveBeenCalledWith(expect.objectContaining({path: '/v1/group/permission', body: {group_id: 'g'}, silentError: true}));
});

it('allows nothing when it cannot ask', async () => {
  worfFetch.mockRejectedValue(new Error('500'));
  const {result} = render();
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current).toMatchObject({canRead: false, groupPermissions: {}});
});

it.each(['resolves', 'rejects'])('is not bothered by an answer that %s after it is gone', async (outcome) => {
  let settle = () => {};
  worfFetch.mockImplementation(() => new Promise((resolve, reject) => {
    settle = () => (outcome === 'resolves' ? resolve({}) : reject(new Error('late')));
  }));
  const {result, unmount} = render();
  unmount();
  settle();
  await Promise.resolve();
  expect(result.current.isLoading).toBe(true);
});
