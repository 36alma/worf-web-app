import {afterEach, describe, expect, it, vi} from 'vitest';
import {browserTimeZone, isInFuture, isoToLocalInput, listTimeZones, localInputToIso, zoneOffsetMinutes} from '../zonedTime';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('zoneOffsetMinutes', () => {
  it.each([
    ['Europe/Budapest', '2026-01-01T00:00:00Z', 60],
    ['Europe/Budapest', '2026-07-01T00:00:00Z', 120],
    ['America/New_York', '2026-01-01T00:00:00Z', -300],
    ['Asia/Kolkata', '2026-01-01T00:00:00Z', 330]
  ])('%s at %s is %i', (zone, at, minutes) => {
    expect(zoneOffsetMinutes(zone, new Date(at))).toBe(minutes);
  });
});

describe('localInputToIso', () => {
  it('writes offsets west of UTC and of half an hour', () => {
    expect(localInputToIso('2026-01-01T09:00', 'America/New_York')).toBe('2026-01-01T09:00:00-05:00');
    expect(localInputToIso('2026-01-01T09:00', 'Asia/Kolkata')).toBe('2026-01-01T09:00:00+05:30');
  });
  it('uses the offset that is valid at that hour on the day the clocks change', () => {
    expect(localInputToIso('2026-03-29T01:30', 'Europe/Budapest')).toBe('2026-03-29T01:30:00+01:00');
    expect(localInputToIso('2026-03-29T03:30', 'Europe/Budapest')).toBe('2026-03-29T03:30:00+02:00');
  });
  it('does not guess at anything else than a date with a time', () => {
    expect(localInputToIso('2026-01-01', 'UTC')).toBe('');
  });
});

describe('isoToLocalInput', () => {
  it('gives the wall clock of the zone, even on another day', () => {
    expect(isoToLocalInput('2026-01-01T02:00:00Z', 'America/New_York')).toBe('2025-12-31T21:00');
  });
  it.each(['', 'soon'])('gives nothing for %j', (iso) => {
    expect(isoToLocalInput(iso, 'UTC')).toBe('');
  });
});

describe('isInFuture', () => {
  it('compares with now', () => {
    vi.useFakeTimers({now: new Date('2026-06-01T12:00:00Z')});
    expect(isInFuture('2026-06-01T12:00:01Z')).toBe(true);
    expect(isInFuture('2026-06-01T12:00:00Z')).toBe(false);
    expect(isInFuture('never')).toBe(false);
  });
});

describe('time zones of the browser', () => {
  it('lists its own zone first, each only once', () => {
    const zones = listTimeZones();
    expect(zones[0]).toBe(browserTimeZone());
    expect(zones).toEqual(expect.arrayContaining(['UTC', 'Europe/Budapest']));
    expect(new Set(zones).size).toBe(zones.length);
  });
  it.each([
    ['has no list', () => []],
    ['fails', () => { throw new Error('unsupported'); }]
  ])('offers the common ones when the browser %s', (_name, supported) => {
    vi.spyOn(Intl as unknown as {supportedValuesOf: () => string[]}, 'supportedValuesOf').mockImplementation(supported);
    const zones = listTimeZones();
    expect(zones).toContain('Europe/London');
    expect(zones.length).toBeLessThanOrEqual(5);
  });
  it('is UTC when the browser does not tell', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(browserTimeZone()).toBe('UTC');
  });
});
