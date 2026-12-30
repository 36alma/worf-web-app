import {expect, it} from 'vitest';
import {getCalendarCopy} from '../copy';

const texts = (value: object, path = ''): [string, string][] =>
  Object.entries(value).flatMap(([key, text]) =>
    typeof text === 'string' ? [[`${path}${key}`, text] as [string, string]] : texts(text as object, `${path}${key}.`)
  );

it('has the same texts in both languages, and none of them empty', () => {
  const [hu, en] = [texts(getCalendarCopy('hu')), texts(getCalendarCopy('en'))];
  expect(hu.map(([key]) => key).sort()).toEqual(en.map(([key]) => key).sort());
  expect([...hu, ...en].filter(([, text]) => !text.trim())).toEqual([]);
  expect(getCalendarCopy('hu').today).toBe('Ma');
  expect(getCalendarCopy('en').today).toBe('Today');
});
