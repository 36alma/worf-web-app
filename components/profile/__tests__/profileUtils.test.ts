import {expect, it} from 'vitest';
import {getProfileInitials, normalizeProfile} from '../profileUtils';

it('normalizeProfile fills in what is missing', () => {
  expect(normalizeProfile({username: 'a', fullname: 'Anna', is_active: 1})).toEqual({
    username: 'a', email: '', full_name: 'Anna', is_active: true, email_verified: false
  });
});

it.each([
  ['Kovács éva Mária', 'x', 'KÉ'],
  ['', 'anna', 'A'],
  [' ', ' ', 'W']
])('the initials of %j / %j are %s', (fullName, username, initials) => {
  expect(getProfileInitials(fullName, username)).toBe(initials);
});
