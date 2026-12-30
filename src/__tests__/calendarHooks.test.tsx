// @vitest-environment jsdom
import type {ReactNode} from 'react';
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CalendarApi} from '@/src/api/calendarApi';
import {CalendarProvider} from '@/src/contexts/CalendarContext';
import {useCalendar} from '@/src/hooks/useCalendar';
import {useCalendars} from '@/src/hooks/useCalendars';
import {useCreateEvent} from '@/src/hooks/useCreateEvent';
import {useDeleteEvent} from '@/src/hooks/useDeleteEvent';
import {useEvents} from '@/src/hooks/useEvents';
import {useUpdateEvent} from '@/src/hooks/useUpdateEvent';

vi.mock('react-hot-toast', () => ({default: {error: vi.fn(), success: vi.fn()}}));

const spy = (name: keyof CalendarApi, data: unknown = {}) =>
  vi.spyOn(CalendarApi.prototype, name).mockResolvedValue({data} as never);

const wrapper = ({children}: {children: ReactNode}) => (
  <CalendarProvider groupId="g" token="tok">{children}</CalendarProvider>
);

const useEverything = () => ({
  list: useCalendars('g'),
  one: useCalendar('g'),
  shown: useEvents('g', 'c1'),
  global: useEvents('g', 'c1', {scope: 'global'}),
  create: useCreateEvent(),
  update: useUpdateEvent(),
  remove: useDeleteEvent()
});

describe('hooks of the calendar', () => {
  let getCalendars: ReturnType<typeof spy>;

  beforeEach(() => {
    getCalendars = spy('getGroupCalendar', [{id: 'c1', name: 'One'}, {id: 'c2', name: 'Two'}]);
    spy('getGroupCalendarEvent', [{id: 'e1', name: 'A'}, {id: 'e2', name: 'B', is_global: true}]);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const render = async () => {
    const view = renderHook(useEverything, {wrapper});
    await waitFor(() => expect(view.result.current.shown.events).toHaveLength(2));
    await waitFor(() => expect(view.result.current.list.calendars).toHaveLength(2));
    return view.result;
  };

  it('select the first calendar until another is chosen', async () => {
    const result = await render();
    expect(result.current.one.calendar?.name).toBe('One');
    act(() => result.current.list.setSelectedCalendar('c2'));
    expect(result.current.one.calendar?.name).toBe('Two');
    expect(result.current.list).toMatchObject({loading: false, error: null, selectedCalendarId: 'c2'});
  });

  it('filter the events by scope', async () => {
    const result = await render();
    expect(result.current.global.events.map(({id}) => id)).toEqual(['e2']);
  });

  it('change the selected calendar', async () => {
    const [create, modify, remove] = [spy('createGroupCalendar'), spy('modifyGroupCalendar'), spy('deleteGroupCalendar')];
    const result = await render();
    await act(() => result.current.one.createCalendar('New'));
    await act(() => result.current.one.updateCalendar('Renamed'));
    await act(() => result.current.one.deleteCalendar());
    expect(create.mock.lastCall?.[0]).toMatchObject({group_id: 'g', calendar_name: 'New'});
    expect(modify.mock.lastCall?.[0]).toMatchObject({group_calendar_id: 'c1', calendar_name: 'Renamed'});
    expect(remove.mock.lastCall?.[0]).toMatchObject({group_calendar_id: 'c1'});
    expect(getCalendars.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('create, change and delete events', async () => {
    const [create, modify, remove] = [spy('createGroupCalendarEvent'), spy('modifyGroupCalendarEvent'), spy('deleteGroupCalendarEvent')];
    const result = await render();
    await act(() => result.current.create({calendarId: 'c1', event: {kind: 'event', name: 'C'}}));
    await act(() => result.current.update({calendarId: 'c1', eventId: 'e1', updates: {name: 'A2'}}));
    expect(result.current.shown.events.find(({id}) => id === 'e1')?.name).toBe('A2');
    await act(() => result.current.remove({calendarId: 'c1', eventId: 'e1'}));
    expect(result.current.shown.events.some(({id}) => id === 'e1')).toBe(false);
    expect([create, modify, remove].map(({mock}) => mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('put a deleted event back when the server refuses', async () => {
    vi.spyOn(CalendarApi.prototype, 'deleteGroupCalendarEvent').mockRejectedValue(new Error('403'));
    const result = await render();
    await act(() => expect(result.current.remove({calendarId: 'c1', eventId: 'e1'})).rejects.toThrow('403'));
    expect(result.current.shown.events.map(({id}) => id)).toEqual(['e1', 'e2']);
    expect(result.current.shown.error).toBe('403');
  });

  it('load again when asked to', async () => {
    const result = await render();
    const before = getCalendars.mock.calls.length;
    await act(() => result.current.list.refetch());
    await act(() => result.current.shown.refetch());
    expect(getCalendars.mock.calls.length).toBe(before + 1);
  });

  it('do nothing without a calendar', async () => {
    getCalendars.mockResolvedValue({data: []} as never);
    const getEvents = spy('getGroupCalendarEvent', []);
    getEvents.mockClear();
    const {result} = renderHook(() => ({one: useCalendar('g'), shown: useEvents('g', '')}), {wrapper});
    await act(() => result.current.one.updateCalendar('x'));
    await act(() => result.current.one.deleteCalendar());
    expect(result.current.one.calendar).toBeNull();
    expect(result.current.shown.events).toEqual([]);
    expect(getEvents).not.toHaveBeenCalled();
  });
});
