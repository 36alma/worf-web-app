import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CalendarService} from '@/src/services/calendarService';
import type {GroupCalendarEvent} from '@/src/types/calendar.types';
import {formatDate, groupEventsByDate, isEventToday, isEventUpcoming, validateEventDates} from '@/src/utils/dateUtils';
import {ClientRateLimiter} from '@/src/utils/rateLimiter';

const event = (startAt: string | null) => ({startAt}) as GroupCalendarEvent;

beforeEach(() => vi.useFakeTimers({now: new Date('2026-06-10T10:00:00Z')}));
afterEach(() => vi.useRealTimers());

describe('dates of events', () => {
  it('are told apart by the day of the user', () => {
    // Already the 11th in Budapest.
    expect([event('2026-06-10T21:59:00Z'), event('2026-06-10T22:01:00Z'), event(null)].map(isEventToday)).toEqual([true, false, false]);
  });
  it('are upcoming only later than now', () => {
    expect([event('2026-06-10T10:00:01Z'), event('2026-06-10T10:00:00Z'), event(null)].map(isEventUpcoming)).toEqual([true, false, false]);
  });
  it('are formatted, unless they are none', () => {
    expect(formatDate('nonsense')).toBe('');
    expect(formatDate(new Date(0))).toBe(formatDate('1970-01-01T00:00:00Z'));
    expect(formatDate(new Date(0))).toContain('1970');
  });
  it('are valid while one is missing, but not when one is nonsense', () => {
    expect([validateEventDates(null, 'x'), validateEventDates('2026-01-01', 'x')]).toEqual([true, false]);
  });
  it('are left out of the days when missing', () => {
    expect(groupEventsByDate([event(null), event('2026-06-10T01:00:00Z'), event('2026-06-10T02:00:00Z')]).get('2026-06-10')).toHaveLength(2);
  });
});

describe('ClientRateLimiter', () => {
  it('stops at the limit until the oldest call has left the window', () => {
    const limiter = new ClientRateLimiter();
    expect(limiter.getStatus('calendar_mutate')).toEqual({category: 'calendar_mutate', used: 0, remaining: 35, resetInMs: 0});
    for (let i = 0; i < 35; i += 1) limiter.record('calendar_mutate');
    vi.advanceTimersByTime(60_000);
    expect(limiter.canProceed('calendar_mutate')).toBe(false);
    expect(limiter.canProceed('event_mutate')).toBe(true);
    expect(limiter.getStatus('calendar_mutate').resetInMs).toBe(4 * 60_000);
    vi.advanceTimersByTime(4 * 60_000 + 1);
    expect(limiter.canProceed('calendar_mutate')).toBe(true);
  });
});

describe('CalendarService', () => {
  const createService = (answer: unknown = {}) => {
    const onError = vi.fn();
    const calls: [string, unknown][] = [];
    const api = new Proxy({}, {
      get: (_target, name: string) => async (payload: unknown) => {
        calls.push([name, payload]);
        if (answer instanceof Error) throw answer;
        return answer;
      }
    });
    return {service: new CalendarService(api as never, onError), calls, onError};
  };
  const ids = {group_id: 'g', group_calendar_id: 'c'};

  it.each([
    'createGroupCalendar', 'modifyGroupCalendar', 'deleteGroupCalendar',
    'createGroupCalendarEvent', 'modifyGroupCalendarEvent', 'deleteGroupCalendarEvent',
    'createGlobalCalendarEvent', 'modifyGlobalCalendarEvent', 'deleteGlobalCalendarEvent'
  ] as const)('%s hands its payload to the API', async (name) => {
    const {service, calls} = createService();
    await service[name](ids as never);
    expect(calls).toEqual([[name, ids]]);
  });

  it('reads events, with what is missing filled in', async () => {
    const {service} = createService({data: {events: [
      {event_id: 7, title: ' T ', all_day: 1, count_n: '3', start_at: ' 2026-01-01 ', is_global: 'true', is_cancelled: '1'},
      {id: 'e', count_n: 'x', group_id: 'g2', calendar_id: 'c2'},
      {id: 'f', count_n: 2},
      {name: 'no id'},
      null
    ]}});
    const events = await service.getGroupCalendarEvents(ids as never);
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      id: '7', groupId: 'g', calendarId: 'c', kind: 'event', allDay: true, countN: 3, startAt: '2026-01-01',
      endAt: null, isGlobal: true, isCancelled: true
    });
    expect(events[1]).toMatchObject({name: 'e', groupId: 'g2', calendarId: 'c2', countN: null, allDay: false});
    expect(events[2].countN).toBe(2);
  });

  it.each([{}, {data: 'x'}, {data: {rows: 'x'}}])('finds no calendar in %j', async (answer) => {
    await expect(createService(answer).service.getGroupCalendars({group_id: 'g'} as never)).resolves.toEqual([]);
  });

  it('leaves out calendars without an id', async () => {
    const {service} = createService({data: [{calendar_name: 'x'}, {id: 'c'}]});
    await expect(service.getGroupCalendars({group_id: 'g'} as never)).resolves.toMatchObject([{id: 'c', name: 'c', description: null}]);
  });

  it('tells about a failure and passes it on', async () => {
    const failure = new Error('why');
    const {service, onError} = createService(failure);
    await expect(service.createGroupCalendar(ids as never)).rejects.toBe(failure);
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it('does not ask the server over its own limit', async () => {
    const {service, calls, onError} = createService();
    for (let i = 0; i < 35; i += 1) await service.createGroupCalendar(ids as never);
    await expect(service.createGroupCalendar(ids as never)).rejects.toThrow('Retry in 300s');
    expect(calls).toHaveLength(35);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(service.getRateLimitStatus('calendar_mutate').remaining).toBe(0);
  });
});
