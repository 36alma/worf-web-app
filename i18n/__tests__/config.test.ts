import {afterEach, describe, expect, it, vi} from 'vitest';

describe('i18n config', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is Hungarian unless the environment says otherwise', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_LOCALE', '');
    expect((await import('../config')).defaultLocale).toBe('hu');
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_LOCALE', 'en');
    expect((await import('../config')).defaultLocale).toBe('en');
  });
});
