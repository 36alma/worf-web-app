import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createCookieJar, type CookieJar} from '@/test/cookieJar';
import {
  ACCESS_COOKIE,
  AUTH_ORIGIN_COOKIE,
  PKCE_LOCALE_COOKIE,
  PKCE_STATE_COOKIE,
  PKCE_VERIFIER_COOKIE,
  REFRESH_COOKIE
} from '@/lib/utils/constants';

const mocks = vi.hoisted(() => ({
  jar: undefined as unknown,
  getAuthServerMetadata: vi.fn(),
  exchangeAuthorizationCode: vi.fn()
}));
vi.mock('next/headers', () => ({cookies: async () => mocks.jar}));
vi.mock('@/lib/server/oauth-discovery', () => ({getAuthServerMetadata: mocks.getAuthServerMetadata}));
vi.mock('@/lib/server/oauth-token', () => ({exchangeAuthorizationCode: mocks.exchangeAuthorizationCode}));

import {GET} from '../route';

const ISSUER = 'https://auth.test';

describe('GET /api/auth/oauth/callback', () => {
  let jar: CookieJar;
  const callback = async (params: Record<string, string>) => {
    const response = await GET(new NextRequest(`https://app.test/api/auth/oauth/callback?${new URLSearchParams(params)}`));
    return new URL(response.headers.get('location') ?? '');
  };
  const good = {code: 'c1', state: 's1', iss: ISSUER};

  beforeEach(() => {
    jar = createCookieJar({[PKCE_VERIFIER_COOKIE]: 'v1', [PKCE_STATE_COOKIE]: 's1', [PKCE_LOCALE_COOKIE]: 'en'});
    mocks.jar = jar;
    mocks.getAuthServerMetadata.mockReset().mockResolvedValue({issuer: ISSUER});
    mocks.exchangeAuthorizationCode
      .mockReset()
      .mockResolvedValue({status: 200, data: {access_token: 'a1', refresh_token: 'r1', expires_in: 300}});
    vi.stubEnv('WORF_OAUTH_REDIRECT_URI', 'https://app.test/cb');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('trades the code for a session and opens the dashboard in the language of the login', async () => {
    const target = await callback(good);
    expect(target.href).toBe('https://app.test/en/dashboard');
    expect(mocks.exchangeAuthorizationCode).toHaveBeenCalledWith({
      code: 'c1',
      redirectUri: 'https://app.test/cb',
      codeVerifier: 'v1'
    });
    expect(jar.get(ACCESS_COOKIE)).toMatchObject({value: 'a1', options: {maxAge: 300}});
    expect(jar.get(REFRESH_COOKIE)?.value).toBe('r1');
    expect(jar.get(AUTH_ORIGIN_COOKIE)?.value).toBe('oauth');
  });

  it('uses the PKCE cookies up, so that the same answer cannot be played again', async () => {
    await callback(good);
    expect(jar.names()).not.toEqual(expect.arrayContaining([PKCE_STATE_COOKIE]));
    expect((await callback(good)).searchParams.get('error')).toBe('invalid_state');
    expect(mocks.exchangeAuthorizationCode).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no issuer', {code: 'c1', state: 's1'}, 'invalid_issuer'],
    ['a foreign issuer', {...good, iss: 'https://evil.test'}, 'invalid_issuer'],
    ['an error from a foreign issuer', {error: 'x', iss: 'https://evil.test'}, 'invalid_issuer'],
    ['an error', {error: 'access_denied', iss: ISSUER}, 'access_denied'],
    ['an error with a description', {error: 'x', error_description: 'Declined', iss: ISSUER}, 'Declined'],
    ['no code', {state: 's1', iss: ISSUER}, 'invalid_request'],
    ['no state', {code: 'c1', iss: ISSUER}, 'invalid_request'],
    ['a state of another length', {...good, state: 's1-longer'}, 'invalid_state'],
    ['another state', {...good, state: 's2'}, 'invalid_state']
  ])('refuses an answer with %s', async (_name, params, reason) => {
    const target = await callback(params as Record<string, string>);
    expect(target.pathname).toBe('/en/auth/login');
    expect(target.searchParams.get('error')).toBe(reason);
    expect(mocks.exchangeAuthorizationCode).not.toHaveBeenCalled();
    expect(jar.get(ACCESS_COOKIE)).toBeUndefined();
  });

  it('asks for a new login when the verifier cookie has expired', async () => {
    jar.delete(PKCE_VERIFIER_COOKIE);
    expect((await callback(good)).searchParams.get('error')).toBe('expired_request');
  });

  it('goes back to the login page while the authorization server is down', async () => {
    mocks.getAuthServerMetadata.mockRejectedValue(new Error('down'));
    expect((await callback(good)).searchParams.get('error')).toBe('temporarily_unavailable');
  });

  it.each([
    [{status: 400, data: {error: 'invalid_grant', error_description: 'Code expired'}}, 'Code expired'],
    [{status: 400, data: {error: 'invalid_grant'}}, 'invalid_grant'],
    [{status: 200, data: {}}, 'token_exchange_failed']
  ])('stores nothing when the exchange fails: %j', async (result, reason) => {
    mocks.exchangeAuthorizationCode.mockResolvedValue(result);
    expect((await callback(good)).searchParams.get('error')).toBe(reason);
    expect(jar.names()).toEqual([]);
  });

  it('accepts a session without a refresh token, but says so in the log', async () => {
    mocks.exchangeAuthorizationCode.mockResolvedValue({status: 200, data: {access_token: 'a1'}});
    expect((await callback(good)).pathname).toBe('/en/dashboard');
    expect(jar.get(REFRESH_COOKIE)).toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('no refresh_token'));
  });
});
