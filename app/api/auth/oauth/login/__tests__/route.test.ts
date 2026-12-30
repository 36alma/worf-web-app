import {createHash} from 'node:crypto';
import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createCookieJar, type CookieJar} from '@/test/cookieJar';
import {PKCE_LOCALE_COOKIE, PKCE_STATE_COOKIE, PKCE_VERIFIER_COOKIE} from '@/lib/utils/constants';

const mocks = vi.hoisted(() => ({jar: undefined as unknown, getAuthServerMetadata: vi.fn()}));
vi.mock('next/headers', () => ({cookies: async () => mocks.jar}));
vi.mock('@/lib/server/oauth-discovery', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/server/oauth-discovery')>()),
  getAuthServerMetadata: mocks.getAuthServerMetadata
}));

import {GET} from '../route';

const login = (query = '') => GET(new NextRequest(`https://app.test/api/auth/oauth/login${query}`));

describe('GET /api/auth/oauth/login', () => {
  let jar: CookieJar;

  beforeEach(() => {
    jar = createCookieJar();
    mocks.jar = jar;
    mocks.getAuthServerMetadata.mockReset().mockResolvedValue({
      issuer: 'https://auth.test',
      authorization_endpoint: 'https://auth.test/oauth/authorize',
      token_endpoint: 'https://auth.test/oauth/token',
      scopes_supported: ['task.read']
    });
    vi.stubEnv('WORF_OAUTH_CLIENT_ID', 'client-1');
    vi.stubEnv('WORF_OAUTH_REDIRECT_URI', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends the browser to the authorization server with a PKCE challenge of the stored verifier', async () => {
    const response = await login('?locale=en');
    const target = new URL(response.headers.get('location') ?? '');
    const query = Object.fromEntries(target.searchParams);

    expect(target.origin + target.pathname).toBe('https://auth.test/oauth/authorize');
    expect(query).toMatchObject({
      response_type: 'code',
      client_id: 'client-1',
      redirect_uri: 'https://app.test/api/auth/oauth/callback',
      code_challenge_method: 'S256',
      state: jar.get(PKCE_STATE_COOKIE)?.value
    });
    const verifier = jar.get(PKCE_VERIFIER_COOKIE)?.value ?? '';
    expect(query.code_challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
    expect(query.scope.split(' ')).toEqual(expect.arrayContaining(['offline_access', 'task.read']));
    expect(jar.get(PKCE_LOCALE_COOKIE)?.value).toBe('en');
  });

  it('puts neither the verifier nor a client secret into the address', async () => {
    const location = (await login()).headers.get('location') ?? '';
    expect(location).not.toContain(jar.get(PKCE_VERIFIER_COOKIE)?.value);
    expect(location).not.toContain('client_secret');
  });

  it('uses a new state and verifier each time', async () => {
    await login();
    const first = [jar.get(PKCE_STATE_COOKIE)?.value, jar.get(PKCE_VERIFIER_COOKIE)?.value];
    await login();
    expect(jar.get(PKCE_STATE_COOKIE)?.value).not.toBe(first[0]);
    expect(jar.get(PKCE_VERIFIER_COOKIE)?.value).not.toBe(first[1]);
  });

  it('goes back to the login page while the authorization server is down, and only to a known locale', async () => {
    mocks.getAuthServerMetadata.mockRejectedValue(new Error('down'));
    const response = await login('?locale=//evil.test');
    expect(response.headers.get('location')).toBe('https://app.test/hu/auth/login?error=temporarily_unavailable');
    expect(jar.names()).toEqual([]);
  });

  it('answers 500 when no client is configured', async () => {
    vi.stubEnv('WORF_OAUTH_CLIENT_ID', '');
    expect((await login()).status).toBe(500);
  });
});
