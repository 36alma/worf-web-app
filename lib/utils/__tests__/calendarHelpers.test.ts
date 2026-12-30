import {describe, expect, it} from 'vitest';
import {formatCalendarTitle, formatEventTime, formatShortDate, getDateLocale} from '../calendarHelpers';

// Built from local parts, so the results do not depend on the time zone of the machine.
const wednesday = new Date(2026, 11, 30, 15, 5);

describe('getDateLocale', () => {
  it.each([['hu', 'hu-HU'], ['HU-hu', 'hu-HU'], ['en', 'en-US'], ['de', 'en-US']])('%s → %s', (language, locale) => {
    expect(getDateLocale(language)).toBe(locale);
  });
});

describe('formatCalendarTitle', () => {
  it('names the month', () => {
    expect(formatCalendarTitle(wednesday, 'month', 'hu')).toBe('2026. december');
    expect(formatCalendarTitle(wednesday, 'month', 'en')).toBe('December 2026');
  });
  it('names the week from Monday to Sunday', () => {
    expect(formatCalendarTitle(wednesday, 'week', 'en')).toBe('Dec 28 - Jan 3, 2027');
    expect(formatCalendarTitle(new Date(2026, 5, 17), 'week', 'hu')).toBe('2026. jún. 15. - jún. 21.');
  });
  it('counts a Sunday to the week that ends with it', () => {
    expect(formatCalendarTitle(new Date(2027, 0, 3), 'week', 'en')).toBe('Dec 28 - Jan 3, 2027');
  });
  it('names the day', () => {
    expect(formatCalendarTitle(wednesday, 'day', 'en')).toBe('Wednesday, December 30, 2026');
    expect(formatCalendarTitle(wednesday, 'day', 'hu')).toBe('2026. december 30., szerda');
  });
});

describe('formatEventTime and formatShortDate', () => {
  it('uses 24 hours in Hungarian and 12 in English', () => {
    expect(formatEventTime(wednesday, 'hu')).toBe('15:05');
    expect(formatEventTime(wednesday, 'en')).toMatch(/^3:05\sPM$/);
  });
  it('writes the date the way the language does', () => {
    expect(formatShortDate(new Date(2026, 0, 5), 'hu')).toBe('2026. 01. 05.');
    expect(formatShortDate(new Date(2026, 0, 5), 'en')).toBe('01/05/2026');
  });
});
