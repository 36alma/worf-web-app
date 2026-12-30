import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createCookieJar, type CookieJar} from '@/test/cookieJar';
import {ACCESS_COOKIE, AUTH_ORIGIN_COOKIE, OAUTH_AUTH_ORIGIN, REFRESH_COOKIE} from '@/lib/utils/constants';

const mocks = vi.hoisted(() => ({jar: undefined as unknown, callWorfApi: vi.fn(), refreshWithOAuthToken: vi.fn()}));
vi.mock('next/headers', () => ({cookies: async () => mocks.jar}));
vi.mock('@/lib/server/worf', () => ({callWorfApi: mocks.callWorfApi}));
vi.mock('@/lib/server/oauth-token', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/server/oauth-token')>()),
  refreshWithOAuthToken: mocks.refreshWithOAuthToken
}));

import {refreshAccessToken} from '../session-refresh';

describe('refreshAccessToken', () => {
  let jar: CookieJar;
  const signIn = (cookies: Record<string, string>) => {
    jar = createCookieJar(cookies);
    mocks.jar = jar;
  };

  beforeEach(() => {
    mocks.callWorfApi.mockReset();
    mocks.refreshWithOAuthToken.mockReset();
    vi.stubEnv('WORF_CLIENT_ID', 'client-1');
    vi.stubEnv('WORF_CLIENT_SECRET', 'secret-1');
    vi.stubEnv('WORF_SCOPES', ' a.read, ,b.write ');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('ends the session when there is no refresh token', async () => {
    signIn({[ACCESS_COOKIE]: 'a'});
    await expect(refreshAccessToken()).resolves.toMatchObject({status: 401});
    expect(jar.names()).toEqual([]);
    expect(mocks.callWorfApi).not.toHaveBeenCalled();
    expect(mocks.refreshWithOAuthToken).not.toHaveBeenCalled();
  });

  describe('of a password session', () => {
    beforeEach(() => signIn({[REFRESH_COOKIE]: 'r1', [ACCESS_COOKIE]: 'a1'}));

    it('trades the refresh token for a new pair', async () => {
      mocks.callWorfApi.mockResolvedValue({status: 200, data: {access_token: 'a2', refresh_token: 'r2'}});
      await expect(refreshAccessToken()).resolves.toMatchObject({status: 200});
      expect(mocks.callWorfApi).toHaveBeenCalledWith('/v1/auth/token', {
        method: 'POST',
        body: {
          grant_type: 'refresh_token',
          client_id: 'client-1',
          client_secret: 'secret-1',
          refresh_token: 'r1',
          scopes: ['a.read', 'b.write']
        }
      });
      expect(jar.get(ACCESS_COOKIE)?.value).toBe('a2');
      expect(jar.get(REFRESH_COOKIE)?.value).toBe('r2');
    });

    it.each([401, 403])('ends the session on %i', async (status) => {
      mocks.callWorfApi.mockResolvedValue({status, data: {}});
      await expect(refreshAccessToken()).resolves.toMatchObject({status});
      expect(jar.names()).toEqual([]);
    });

    it('keeps the session when the server only has trouble', async () => {
      mocks.callWorfApi.mockResolvedValue({status: 502, data: {}});
      await expect(refreshAccessToken()).resolves.toMatchObject({status: 502});
      expect(jar.get(REFRESH_COOKIE)?.value).toBe('r1');
    });

    it('says so when the client is not configured, and keeps the session', async () => {
      vi.stubEnv('WORF_CLIENT_SECRET', '');
      await expect(refreshAccessToken()).resolves.toMatchObject({status: 500});
      expect(mocks.callWorfApi).not.toHaveBeenCalled();
      expect(jar.get(REFRESH_COOKIE)?.value).toBe('r1');
    });
  });

  describe('of an OAuth session', () => {
    beforeEach(() => signIn({[REFRESH_COOKIE]: 'r1', [AUTH_ORIGIN_COOKIE]: OAUTH_AUTH_ORIGIN}));

    it('stores the rotated pair and stays an OAuth session', async () => {
      mocks.refreshWithOAuthToken.mockResolvedValue({
        status: 200,
        data: {access_token: 'a2', refresh_token: 'r2', expires_in: 300}
      });
      await expect(refreshAccessToken()).resolves.toMatchObject({status: 200});
      expect(mocks.refreshWithOAuthToken).toHaveBeenCalledWith('r1');
      expect(mocks.callWorfApi).not.toHaveBeenCalled();
      expect(jar.get(ACCESS_COOKIE)).toMatchObject({value: 'a2', options: {maxAge: 300}});
      expect(jar.get(REFRESH_COOKIE)?.value).toBe('r2');
      expect(jar.get(AUTH_ORIGIN_COOKIE)?.value).toBe(OAUTH_AUTH_ORIGIN);
    });

    it.each([
      [400, {error: 'invalid_grant'}],
      [401, {}],
      [403, {}]
    ])('ends the session on %i %j', async (status, data) => {
      mocks.refreshWithOAuthToken.mockResolvedValue({status, data});
      await refreshAccessToken();
      expect(jar.names()).toEqual([]);
    });

    it('keeps the session while the authorization server is unavailable', async () => {
      mocks.refreshWithOAuthToken.mockResolvedValue({status: 503, data: {error: 'temporarily_unavailable'}});
      await expect(refreshAccessToken()).resolves.toMatchObject({status: 503});
      expect(jar.get(REFRESH_COOKIE)?.value).toBe('r1');
    });
  });
});
