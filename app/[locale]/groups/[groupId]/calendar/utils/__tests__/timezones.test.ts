import {expect, it} from 'vitest';
import {getTimezoneDisplayName, getTimezoneGroups, getTimezoneLongName, getTimezoneOffset} from '../timezones';

const zones = getTimezoneGroups('hu').flatMap((group) => group.zones);

it('names the continents in the language of the user', () => {
  expect(getTimezoneGroups('hu').map(({label}) => label)).toContain('Európa');
  expect(getTimezoneGroups('en').map(({label}) => label)).toContain('Europe');
  expect(getTimezoneGroups('de' as never).map(({label}) => label)).toContain('Europe');
});
it('offers each zone once, and only those that exist', () => {
  expect(new Set(zones).size).toBe(zones.length);
  expect(zones.filter((zone) => getTimezoneOffset(zone) === '')).toEqual([]);
});
it('shows the city', () => {
  expect(getTimezoneDisplayName('America/Argentina/Buenos_Aires', 'hu')).toBe('Buenos Aires');
  expect(getTimezoneDisplayName('UTC', 'hu')).toBe('UTC');
});
it('knows the long name and the offset, and nothing of an unknown zone', () => {
  expect(getTimezoneLongName('Europe/Budapest', 'hu')).toMatch(/közép-európai/);
  expect(getTimezoneOffset('Asia/Kolkata')).toBe('GMT+5:30');
  expect([getTimezoneLongName('No/Where', 'hu'), getTimezoneOffset('No/Where')]).toEqual(['', '']);
});
