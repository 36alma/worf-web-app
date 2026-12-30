import {describe, expect, it, vi} from 'vitest';
import {createCookieJar} from '@/test/cookieJar';

const state = vi.hoisted(() => ({jar: undefined as unknown}));
vi.mock('next/headers', () => ({cookies: async () => state.jar}));

import {getServerAccessToken, getServerAuthOrigin, getServerMfaToken, getServerRefreshToken} from '../cookies';

describe('server cookies', () => {
  it('reads each value from its own cookie', async () => {
    state.jar = createCookieJar({
      worf_access_token: 'a',
      worf_refresh_token: 'r',
      worf_mfa_token: 'm',
      worf_auth_origin: 'oauth'
    });
    await expect(
      Promise.all([getServerAccessToken(), getServerRefreshToken(), getServerMfaToken(), getServerAuthOrigin()])
    ).resolves.toEqual(['a', 'r', 'm', 'oauth']);
  });

  it('gives undefined for a cookie that is not there', async () => {
    state.jar = createCookieJar();
    await expect(getServerAccessToken()).resolves.toBeUndefined();
  });
});
