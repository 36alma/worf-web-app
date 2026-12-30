// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useCalendar} from '../useCalendar';

const api = vi.hoisted(() => ({
  createGlobalCalendarEvent: vi.fn(), createGroupCalendar: vi.fn(), createGroupCalendarEvent: vi.fn(), deleteGlobalCalendarEvent: vi.fn(),
  deleteGroupCalendar: vi.fn(), deleteGroupCalendarEvent: vi.fn(), getGroupCalendarEvents: vi.fn(), getGroupCalendars: vi.fn(),
  modifyGlobalCalendarEvent: vi.fn(), modifyGroupCalendar: vi.fn(), modifyGroupCalendarEvent: vi.fn()
}));
const getUserGroups = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/calendar', () => api);
vi.mock('@/lib/api/groups', () => ({getUserGroups}));

const ids = {group_id: 'g1', group_calendar_id: 'c1'};
const data = {kind: 'event', name: 'N'};

beforeEach(() => {
  Object.values(api).forEach((call) => call.mockReset().mockResolvedValue({data: {}}));
  getUserGroups.mockReset().mockResolvedValue({data: {data: [{group_id: 'g1', group_name: 'One'}, {id: 'g2'}, {name: 'no id'}]}});
  api.getGroupCalendars.mockResolvedValue({data: {calendars: [{group_calendar_id: 'c1', calendar_name: 'Cal', calendar_description: 'd'}, {id: 'c2'}, {}]}});
  api.getGroupCalendarEvents.mockResolvedValue({data: [
    {group_calendar_event_id: 'e1', title: 'A', all_day: 'yes', count_n: '3', is_cancelled: 1, start_at: 's'},
    {id: 'e2', is_global: true, count_n: 2, all_day: {}}, {name: 'no id'}
  ]});
});
afterEach(cleanup);

const render = async (initialGroupId?: string) => {
  const {result} = renderHook(() => useCalendar({initialGroupId}));
  await waitFor(() => expect(result.current.loading).toBe(false));
  await waitFor(() => expect(result.current.calendarId).not.toBe(''));
  await waitFor(() => expect(result.current.events.length).toBeGreaterThan(0));
  return result;
};

describe('useCalendar', () => {
  it('opens the first calendar of the first group', async () => {
    const result = await render();
    expect(result.current.groups).toEqual([{id: 'g1', name: 'One'}, {id: 'g2', name: 'g2'}]);
    expect(result.current.selectedCalendar).toMatchObject({id: 'c1', groupId: 'g1', name: 'Cal', description: 'd'});
    expect(result.current.calendars[1]).toMatchObject({id: 'c2', name: 'c2', description: undefined});
    expect(result.current.events).toMatchObject([
      {id: 'e1', groupCalendarId: 'c1', name: 'A', kind: 'event', allDay: true, countN: 3, isCancelled: true, startAt: 's', isGlobal: false},
      {id: 'e2', name: 'e2', isGlobal: true, countN: 2, allDay: false, endAt: undefined}
    ]);
  });

  it('opens the group of the page even when the groups cannot be listed', async () => {
    getUserGroups.mockRejectedValue(new Error('403'));
    const result = await render('g9');
    expect(result.current).toMatchObject({groupId: 'g9', groups: [], error: null});
    expect(api.getGroupCalendars).toHaveBeenCalledWith({group_id: 'g9'});
  });

  it('filters by scope', async () => {
    const result = await render('g1');
    act(() => result.current.setScopeFilter('group'));
    await waitFor(() => expect(result.current.events.map(({id}) => id)).toEqual(['e1']));
    act(() => {
      result.current.setScopeFilter('global');
      result.current.setIncludeCancelled(true);
    });
    await waitFor(() => expect(api.getGroupCalendarEvents).toHaveBeenLastCalledWith({...ids, include_cancelled: true, only_global: true}));
  });

  it('changes calendars', async () => {
    const result = await render('g1');
    await act(() => result.current.createCalendar('New', ''));
    await act(() => result.current.updateCalendar('c2', 'Second'));
    await act(() => result.current.deleteCalendar('c2'));
    expect(api.createGroupCalendar).toHaveBeenCalledWith({group_id: 'g1', calendar_name: 'New', calendar_description: undefined});
    expect(api.modifyGroupCalendar).toHaveBeenCalledWith({group_id: 'g1', group_calendar_id: 'c2', calendar_name: 'Second', calendar_description: undefined});
    expect(api.deleteGroupCalendar).toHaveBeenCalledWith({group_id: 'g1', group_calendar_id: 'c2'});
    expect(result.current.saving).toBe(false);
  });

  it('saves an event where it belongs: in the group, or for everyone', async () => {
    const result = await render('g1');
    await act(() => result.current.upsertEvent({scope: 'group', data}));
    await act(() => result.current.upsertEvent({scope: 'global', data}));
    await act(() => result.current.upsertEvent({scope: 'group', eventId: 'e', data}));
    await act(() => result.current.upsertEvent({scope: 'global', eventId: 'e', data}));
    expect(api.createGroupCalendarEvent.mock.calls).toEqual([[{...ids, ...data}]]);
    expect(api.createGlobalCalendarEvent.mock.calls).toEqual([[{...ids, ...data}]]);
    expect(api.modifyGroupCalendarEvent.mock.calls).toEqual([[{...ids, group_calendar_event_id: 'e', ...data}]]);
    expect(api.modifyGlobalCalendarEvent.mock.calls).toEqual([[{...ids, group_calendar_event_id: 'e', ...data}]]);
  });

  it('moves and deletes events', async () => {
    const result = await render('g1');
    const [own, global] = result.current.events;
    await act(() => result.current.moveEvent(own, 'from', 'to'));
    await act(() => result.current.moveEvent(global, 'from', 'to'));
    expect(api.modifyGroupCalendarEvent.mock.lastCall?.[0]).toMatchObject({group_calendar_event_id: 'e1', start_at: 'from', end_at: 'to', all_day: true});
    expect(api.modifyGlobalCalendarEvent.mock.lastCall?.[0]).toMatchObject({group_calendar_event_id: 'e2'});
    await act(() => result.current.deleteEvent(own));
    await act(() => result.current.deleteEvent(global));
    expect(api.deleteGroupCalendarEvent).toHaveBeenCalledWith({...ids, group_calendar_event_id: 'e1'});
    expect(api.deleteGlobalCalendarEvent).toHaveBeenCalledWith({group_calendar_event_id: 'e2'});
  });

  it('has nothing to change without a group', async () => {
    getUserGroups.mockResolvedValue({data: null});
    const {result} = renderHook(() => useCalendar());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({calendars: [], events: [], selectedCalendar: null});
    const {createCalendar, updateCalendar, deleteCalendar, upsertEvent, deleteEvent} = result.current;
    for (const change of [
      () => createCalendar('x'), () => updateCalendar('c'), () => deleteCalendar('c'),
      () => upsertEvent({scope: 'group', data}), () => deleteEvent({} as never)
    ]) await expect(change()).rejects.toThrow('required');
  });

  it('has no events without a calendar', async () => {
    api.getGroupCalendars.mockResolvedValue({data: {rows: 'x'}});
    const {result} = renderHook(() => useCalendar({initialGroupId: 'g1'}));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.events).toEqual([]);
    expect(api.getGroupCalendarEvents).not.toHaveBeenCalled();
  });

  it.each([
    [{response: {data: {message: 'from the server'}}}, 'from the server'],
    [{response: {data: {error: 'code'}}}, 'code'],
    [new Error('network'), 'network'],
    [{}, 'Calendar request failed'],
    ['text', 'Calendar request failed']
  ])('tells why it failed: %j', async (reason, message) => {
    api.getGroupCalendars.mockRejectedValue(reason);
    const {result} = renderHook(() => useCalendar({initialGroupId: 'g1'}));
    await waitFor(() => expect(result.current).toMatchObject({error: message, loading: false}));
  });
});
