import {describe, expect, it} from 'vitest';
import en from '@/messages/en.json';
import hu from '@/messages/hu.json';

const keysOf = (value: unknown, path = ''): string[] =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, inner]) => keysOf(inner, path ? `${path}.${key}` : key))
    : [path];

describe('messages', () => {
  const keys = {en: new Set(keysOf(en)), hu: new Set(keysOf(hu))};

  it('has every Hungarian text in English too, and the other way round', () => {
    expect([...keys.hu].filter((key) => !keys.en.has(key))).toEqual([]);
    expect([...keys.en].filter((key) => !keys.hu.has(key))).toEqual([]);
  });
});
