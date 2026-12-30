import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createCookieJar, type CookieJar} from '@/test/cookieJar';
import {ACCESS_COOKIE, AUTH_ORIGIN_COOKIE, MFA_COOKIE, REFRESH_COOKIE} from '@/lib/utils/constants';

const state = vi.hoisted(() => ({jar: undefined as unknown}));
vi.mock('next/headers', () => ({cookies: async () => state.jar}));

import {clearAuthCookies, jsonWithStatus, setAuthCookies} from '../auth';

describe('auth cookies', () => {
  let jar: CookieJar;
  beforeEach(() => {
    jar = createCookieJar();
    state.jar = jar;
  });

  it('stores the tokens where no script can read them, the access token for as long as it lives', async () => {
    await setAuthCookies({access_token: 'a', refresh_token: 'r', expires_in: 600});
    expect(jar.get(ACCESS_COOKIE)).toMatchObject({value: 'a', options: {httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600}});
    expect(jar.get(REFRESH_COOKIE)).toMatchObject({value: 'r', options: {httpOnly: true, maxAge: 60 * 60 * 24 * 30}});
  });

  it('drops a pending MFA token once a sign-in does not ask for one', async () => {
    await setAuthCookies({multi_factor_token: 'm'});
    expect(jar.names()).toEqual([MFA_COOKIE]);
    expect(jar.get(MFA_COOKIE)?.options).toMatchObject({maxAge: 600});
    await setAuthCookies({access_token: 'a'});
    expect(jar.names()).toEqual([ACCESS_COOKIE]);
  });

  it('keeps the stored refresh token when the answer has none', async () => {
    jar.set(REFRESH_COOKIE, 'old');
    await setAuthCookies({access_token: 'a'});
    expect(jar.get(REFRESH_COOKIE)?.value).toBe('old');
  });

  it('clears every session cookie and nothing else', async () => {
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, MFA_COOKIE, AUTH_ORIGIN_COOKIE, 'theme']) jar.set(name, 'x');
    await clearAuthCookies();
    expect(jar.names()).toEqual(['theme']);
  });

  it('answers JSON with the given status', async () => {
    const response = jsonWithStatus({message: 'no'}, 418);
    expect(response.status).toBe(418);
    await expect(response.json()).resolves.toEqual({message: 'no'});
  });
});
