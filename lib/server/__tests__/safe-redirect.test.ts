import {describe, expect, it} from 'vitest';
import {defaultLocale} from '@/i18n/config';
import {resolveSameOrigin, safeLocale} from '../safe-redirect';

const origin = 'https://app.test';

describe('resolveSameOrigin', () => {
  it('keeps an in-app path with its query', () => {
    expect(resolveSameOrigin('/hu/dashboard?tab=1', origin)?.href).toBe('https://app.test/hu/dashboard?tab=1');
  });

  it.each(['//evil.test', '/\\evil.test', '/\t/evil.test', '/\n\\evil.test', 'https://evil.test', 'javascript:alert(1)', '', null])(
    'refuses %j',
    (path) => {
      expect(resolveSameOrigin(path, origin)).toBeNull();
    }
  );

  it('refuses everything when the origin itself is not valid', () => {
    expect(resolveSameOrigin('/hu', 'not an origin')).toBeNull();
  });
});

describe('safeLocale', () => {
  it('keeps a known locale', () => {
    expect(safeLocale('en')).toBe('en');
  });

  it.each(['/evil.test', '\\evil.test', 'de', '', null, undefined])('replaces %j', (locale) => {
    expect(safeLocale(locale)).toBe(defaultLocale);
  });
});
