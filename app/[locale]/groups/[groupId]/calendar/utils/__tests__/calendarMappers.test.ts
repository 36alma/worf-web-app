import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  detectRepeatFrequency,
  formatEventDate,
  getInitialEventFormValues,
  mapCalendarsPayload,
  mapEventsPayload,
  normalizePermissionMap,
  toFullCalendarEvent,
  toInputValue,
  toIsoValue
} from '../calendarMappers';

const [full] = mapEventsPayload([{
  id: 'e', name: 'A', kind: 'TASK', location: ' X ', all_day: 'true', start_at: '2026-06-10T08:00:00Z', end_at: '2026-06-10T09:00:00Z',
  timezone: 'UTC', rrule: 'FREQ=DAILY', until_at: null, count_n: '3', is_global: 1, is_cancelled: 'yes'
}], 'c');

describe('lists from the server', () => {
  it.each([
    ['a list', [{id: 'c'}]],
    ['data', {data: [{id: 'c'}]}],
    ['something deeper', {status: 'ok', answer: {inner: {calendars: [{id: 'c'}]}}}],
    ['JSON as text', '{"answer":"[{\\"id\\":\\"c\\"}]"}']
  ])('are found in %s', (_name, payload) => {
    expect(mapCalendarsPayload(payload)).toMatchObject([{id: 'c', name: 'Calendar', description: null}]);
  });
  it.each([null, 'text', 5, {}, {data: {}}])('are empty for %j', (payload) => {
    expect(mapCalendarsPayload(payload)).toEqual([]);
  });
  it('leave out what has no id', () => {
    expect(mapCalendarsPayload([{calendar_name: 'x'}, null, {}])).toEqual([]);
    expect(mapEventsPayload([{name: 'x'}], 'c')).toEqual([]);
  });
});

describe('mapEventsPayload', () => {
  it('reads every field', () => {
    expect(full).toMatchObject({
      id: 'e', calendarId: 'c', name: 'A', kind: 'task', location: 'X', allDay: true, countN: 3, untilAt: null, isGlobal: true, isCancelled: true
    });
  });
  it('fills in what is missing', () => {
    const [event] = mapEventsPayload([{event_id: 5, kind: 'SINGLE', count_n: 'x', group_calendar_id: ' '}], 'c');
    expect(event).toMatchObject({id: '5', calendarId: 'c', name: 'Untitled event', kind: 'event', countN: null, allDay: false});
    expect(mapEventsPayload([{id: 1, count_n: 2}], 'c')[0].countN).toBe(2);
  });
});

describe('normalizePermissionMap', () => {
  it('finds the map and reads its values', () => {
    expect(normalizePermissionMap({data: [{'a.b': 1, 'a.c': 'false', 'a.d': ' True ', 'a.e': '0', 'a.f': true, note: 'x'}]})).toEqual({
      'a.b': true, 'a.c': false, 'a.d': true, 'a.e': false, 'a.f': true
    });
  });
  it('grants nothing without one', () => {
    expect(normalizePermissionMap({ok: true, message: 'x'})).toEqual({});
  });
});

describe('toFullCalendarEvent', () => {
  it('carries the event itself, and marks a cancelled one', () => {
    expect(toFullCalendarEvent(full)).toMatchObject({
      id: 'e', title: 'A', start: full.startAt, allDay: true, classNames: ['fc-event-cancelled'], extendedProps: {source: full}
    });
    expect(toFullCalendarEvent({...full, startAt: null, endAt: null, isCancelled: false})).toMatchObject({start: undefined, end: undefined, classNames: []});
  });
});

it.each([
  ['FREQ=DAILY', 'DAILY'], ['freq=monthly;INTERVAL=2', 'MONTHLY'], ['FREQ=YEARLY', 'YEARLY'], ['FREQ=WEEKLY', 'WEEKLY'], [null, 'WEEKLY']
])('detectRepeatFrequency(%j) is %s', (rrule, frequency) => {
  expect(detectRepeatFrequency(rrule)).toBe(frequency);
});

describe('values of the form', () => {
  it('are in the time of the user', () => {
    expect(toInputValue('2026-06-10T08:00:00Z', false)).toBe('2026-06-10T10:00');
    expect(toIsoValue('2026-06-10T10:00', false)).toBe('2026-06-10T08:00:00.000Z');
  });
  // The day starts at 22:00 UTC of the day before.
  it('keep the day of an all-day event when it is saved and opened again', () => {
    const saved = toIsoValue('2026-06-10', true);
    expect(saved).toBe('2026-06-09T22:00:00.000Z');
    expect(toInputValue(saved, true)).toBe('2026-06-10');
  });
  it('are empty for no date', () => {
    expect([toInputValue(null, false), toInputValue('x', true)]).toEqual(['', '']);
    expect([toIsoValue(' ', false), toIsoValue('x', true)]).toEqual([null, null]);
  });
});

describe('getInitialEventFormValues', () => {
  beforeEach(() => vi.useFakeTimers({now: new Date('2026-06-10T08:00:00Z')}));
  afterEach(() => vi.useRealTimers());

  it('start with the event', () => {
    expect(getInitialEventFormValues({...full, allDay: false}, null, 'Europe/Budapest')).toMatchObject({
      name: 'A', kind: 'task', startAt: '2026-06-10T10:00', endAt: '2026-06-10T11:00', location: 'X', timezone: 'UTC',
      repeatEnabled: true, repeatFrequency: 'DAILY', repeatEnds: 'count', countN: '3'
    });
    expect(getInitialEventFormValues({...full, location: null, timezone: null, rrule: null, countN: null}, null, 'Europe/Budapest')).toMatchObject({
      location: '', timezone: 'Europe/Budapest', repeatEnabled: false, repeatEnds: 'until', countN: ''
    });
  });
  it('take the chosen time, or an hour from now', () => {
    expect(getInitialEventFormValues(null, {startAt: '2026-06-11T08:00:00Z', endAt: null, allDay: false}, 'UTC')).toMatchObject({
      startAt: '2026-06-11T10:00', endAt: '2026-06-11T11:00'
    });
    expect(getInitialEventFormValues(null, null, 'UTC')).toMatchObject({startAt: '2026-06-10T10:00', endAt: '2026-06-10T11:00', allDay: false});
  });
  it('take the chosen days', () => {
    expect(getInitialEventFormValues(null, {startAt: '2026-06-11', endAt: '2026-06-12', allDay: true}, 'UTC')).toMatchObject({
      startAt: '2026-06-11', endAt: '2026-06-12', allDay: true
    });
  });
});

it('formatEventDate shows the time of the zone, and nothing for no date', () => {
  expect(formatEventDate('2026-06-10T08:00:00Z', 'hu')).toContain('10:00');
  expect(formatEventDate('2026-06-10T08:00:00Z', 'hu', 'UTC')).toContain('8:00');
  expect([formatEventDate(null, 'hu'), formatEventDate('x', 'hu')]).toEqual(['', '']);
});
