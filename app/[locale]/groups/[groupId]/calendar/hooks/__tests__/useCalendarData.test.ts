// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {EventFormValues} from '../../types';
import {getInitialEventFormValues} from '../../utils/calendarMappers';
import {useCalendarData} from '../useCalendarData';

const worfFetch = vi.hoisted(() => vi.fn());
vi.mock('../../utils/worfCalendarClient', () => ({worfFetch}));

const copy = {toasts: {
  calendarCreated: 'cal+', calendarUpdated: 'cal~', calendarDeleted: 'cal-', eventCreated: 'ev+', eventUpdated: 'ev~', eventDeleted: 'ev-'
}};
const API = '/v1/group/calendar';
const values: EventFormValues = {
  name: ' New ', kind: 'event', allDay: false, startAt: '2026-06-10T10:00', endAt: '', location: ' ', timezone: 'Europe/Budapest',
  repeatEnabled: false, repeatFrequency: 'WEEKLY', repeatEnds: 'until', untilAt: '', countN: ''
};

describe('useCalendarData', () => {
  let answers: Record<string, unknown>;
  const sent = (path: string) =>
    worfFetch.mock.calls.map(([options]) => options as {path: string; body: object; successMessage?: string}).filter((options) => options.path === `${API}${path}`);

  beforeEach(() => {
    answers = {
      '/get': {data: [{id: 'c1', name: 'One', description: 'd'}, {id: 'c2', name: 'Two'}]},
      '/event/get': {data: [{id: 'e1', name: 'A', start_at: '2026-06-10T08:00:00.000Z'}, {id: 'e2', name: 'B'}]}
    };
    worfFetch.mockReset().mockImplementation(async ({path}: {path: string}) => {
      const answer = answers[path.slice(API.length)] ?? {};
      if (answer instanceof Error) throw answer;
      return answer;
    });
  });
  afterEach(cleanup);

  const render = async (enabled = true) => {
    const view = renderHook((props: {enabled: boolean}) => useCalendarData({groupId: 'g', locale: 'hu', copy, ...props}), {initialProps: {enabled}});
    if (enabled) await waitFor(() => expect(view.result.current.isCalendarsLoading).toBe(false));
    return view;
  };

  it('loads the calendars and the events of the first one', async () => {
    const {result} = await render();
    expect(result.current.activeCalendar?.name).toBe('One');
    expect(result.current.events.map(({id}) => id)).toEqual(['e1', 'e2']);
    expect(sent('/event/get')[0].body).toEqual({group_id: 'g', group_calendar_id: 'c1', include_cancelled: false});
  });

  it('asks for nothing, and shows nothing, while it is not enabled', async () => {
    const {result, rerender} = await render(false);
    expect(worfFetch).not.toHaveBeenCalled();
    await act(() => result.current.refreshCalendars());
    await act(() => result.current.selectCalendar('c1'));
    expect(worfFetch).not.toHaveBeenCalled();
    rerender({enabled: true});
    await waitFor(() => expect(result.current.events).toHaveLength(2));
    rerender({enabled: false});
    expect(result.current).toMatchObject({calendars: [], events: [], activeCalendarId: ''});
  });

  it('has no events without a calendar', async () => {
    answers['/get'] = {data: []};
    const {result} = await render();
    expect(result.current).toMatchObject({activeCalendar: null, events: []});
    expect(sent('/event/get')).toEqual([]);
    await act(async () => expect(await result.current.createEvent(values)).toBeNull());
    expect(sent('/event/create')).toEqual([]);
  });

  it('switches to another calendar', async () => {
    const {result} = await render();
    await act(() => result.current.selectCalendar('c2'));
    expect(result.current.activeCalendarId).toBe('c2');
    expect(sent('/event/get')[1].body).toMatchObject({group_calendar_id: 'c2'});
  });

  it('creates, changes and deletes a calendar', async () => {
    const {result} = await render();
    await act(() => result.current.createCalendar({calendarName: ' New ', calendarDescription: ' '}));
    expect(sent('/create')[0]).toMatchObject({body: {group_id: 'g', calendar_name: 'New', calendar_description: null}, successMessage: 'cal+'});

    const [one, two] = result.current.calendars;
    await act(() => result.current.updateCalendar(two, {calendarName: 'Second', calendarDescription: ''}));
    expect(sent('/modify')[0].body).toEqual({group_id: 'g', group_calendar_id: 'c2', calendar_name: 'Second'});
    expect(result.current.activeCalendarId).toBe('c2');

    await act(() => result.current.deleteCalendar(one));
    expect(sent('/delete')[0].body).toEqual({group_id: 'g', group_calendar_id: 'c1'});
    expect(result.current.isMutating).toBe(false);
  });

  it('sends no change when nothing has changed', async () => {
    const {result} = await render();
    const [one] = result.current.calendars;
    const [event] = result.current.events;
    await act(() => result.current.updateCalendar(one, {calendarName: 'One ', calendarDescription: 'd'}));
    await act(() => result.current.updateEvent({...event, timezone: 'UTC'}, getInitialEventFormValues(event, null, 'UTC')));
    expect([sent('/modify'), sent('/event/modify')]).toEqual([[], []]);
  });

  describe('events', () => {
    const create = async (over: Partial<EventFormValues>) => {
      const {result} = await render();
      await act(async () => void (await result.current.createEvent({...values, ...over})));
      return sent('/event/create')[0].body;
    };
    it('are single without a repetition', async () => {
      expect(await create({})).toEqual({
        group_id: 'g', group_calendar_id: 'c1', kind: 'SINGLE', name: 'New', location: null, all_day: false,
        start_at: '2026-06-10T08:00:00.000Z', end_at: null, rrule: null, until_at: null, count_n: null, timezone: 'Europe/Budapest', is_global: false
      });
    });
    it('are a series that ends at a date or after a number of times', async () => {
      const series = {repeatEnabled: true, endAt: '2026-06-10T11:00', untilAt: '2026-07-01T00:00', countN: '4'};
      expect(await create({...series, repeatEnds: 'until'})).toMatchObject({
        kind: 'SERIES', rrule: 'FREQ=WEEKLY', end_at: '2026-06-10T09:00:00.000Z', until_at: '2026-06-30T22:00:00.000Z', count_n: null
      });
      cleanup();
      worfFetch.mockClear();
      expect(await create({...series, repeatEnds: 'count'})).toMatchObject({until_at: null, count_n: 4});
    });
    it.each([
      [{data: {group_calendar_event_id: 9}}, '9'],
      [{id: 'x'}, 'x'],
      [null, '']
    ])('give their id from the answer %j', async (answer, id) => {
      const {result} = await render();
      worfFetch.mockResolvedValueOnce(answer);
      await act(async () => expect(await result.current.createEvent(values, 'c2')).toBe(id));
      expect(sent('/event/create')[0].body).toMatchObject({group_calendar_id: 'c2'});
    });
    it('send only what has changed', async () => {
      const {result} = await render();
      const [event] = result.current.events;
      const form = getInitialEventFormValues(event, null, '');
      await act(() => result.current.updateEvent(event, {...form, name: 'A2'}));
      expect(sent('/event/modify')[0].body).toEqual({group_id: 'g', group_calendar_id: 'c1', group_calendar_event_id: 'e1', name: 'A2'});
    });
    it('disappear when deleted', async () => {
      const {result} = await render();
      await act(() => result.current.deleteEvent(result.current.events[0]));
      expect(result.current.events.map(({id}) => id)).toEqual(['e2']);
    });
    it('move at once, and back when the server refuses', async () => {
      const {result} = await render();
      const patch = {start_at: '2026-06-11T08:00:00Z', end_at: null, all_day: true};
      await act(() => result.current.updateEventSchedule(result.current.events[0], patch));
      expect(result.current.events[0]).toMatchObject({startAt: patch.start_at, allDay: true});
      answers['/event/modify'] = new Error('403');
      await act(() => expect(result.current.updateEventSchedule(result.current.events[0], {...patch, start_at: 'x'})).rejects.toThrow('403'));
      expect(result.current.events[0].startAt).toBe(patch.start_at);
    });
  });

  it('stays as it was, without throwing, when a change fails', async () => {
    const {result} = await render();
    for (const path of ['/create', '/modify', '/delete', '/event/create', '/event/modify', '/event/delete']) answers[path] = new Error('500');
    const {calendars: [calendar], events: [event]} = result.current;
    const form = {calendarName: 'x', calendarDescription: ''};
    await act(() => result.current.createCalendar(form));
    await act(() => result.current.updateCalendar(calendar, form));
    await act(() => result.current.deleteCalendar(calendar));
    await act(async () => expect(await result.current.createEvent(values)).toBeNull());
    await act(() => result.current.updateEvent(event, values));
    await act(() => result.current.deleteEvent(event));
    expect(result.current).toMatchObject({isMutating: false, activeCalendarId: 'c1'});
    expect(result.current.events).toHaveLength(2);
  });
});
