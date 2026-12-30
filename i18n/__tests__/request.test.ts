import {describe, expect, it, vi} from 'vitest';
import en from '@/messages/en.json';
import hu from '@/messages/hu.json';

vi.mock('next-intl/server', () => ({getRequestConfig: (load: unknown) => load}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  }
}));

import requestConfig from '../request';

const load = requestConfig as unknown as (params: object) => Promise<{locale: string; messages: object}>;

describe('i18n request config', () => {
  it('loads the messages of the locale in the address', async () => {
    await expect(load({requestLocale: Promise.resolve('en')})).resolves.toEqual({locale: 'en', messages: en});
  });
  it('prefers a locale that was asked for by name', async () => {
    await expect(load({locale: 'hu', requestLocale: Promise.resolve('en')})).resolves.toEqual({locale: 'hu', messages: hu});
  });
  it('falls back to the default one', async () => {
    await expect(load({requestLocale: Promise.resolve(undefined)})).resolves.toMatchObject({locale: 'hu'});
  });
  it('answers 404 for a locale the app does not have', async () => {
    await expect(load({requestLocale: Promise.resolve('../en')})).rejects.toThrow('NOT_FOUND');
  });
});
