import {NextRequest} from 'next/server';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';

const {refreshAccessToken} = vi.hoisted(() => ({refreshAccessToken: vi.fn()}));
vi.mock('@/lib/server/session-refresh', () => ({refreshAccessToken}));

import {GET, POST} from '../route';

const refreshed = {status: 200, data: {access_token: 'access-1', refresh_token: 'refresh-1'}};
const locationOf = async (query: string) =>
  (await GET(new NextRequest(`https://app.test/api/auth/token?${query}`))).headers.get('location');

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('never puts the tokens into the response body', async () => {
  refreshAccessToken.mockResolvedValue(refreshed);
  const response = await POST();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({message: 'refreshed'});
});

it('does not pass on what a validation error echoes', async () => {
  refreshAccessToken.mockResolvedValue({status: 422, data: {detail: [{input: {client_secret: 's3cret'}}]}});
  const response = await POST();
  expect(response.status).toBe(422);
  expect(await response.text()).not.toContain('s3cret');
});

it('redirects inside the app only', async () => {
  refreshAccessToken.mockResolvedValue(refreshed);
  expect(await locationOf('redirect=/en/dashboard&fallback=/en/auth/login')).toBe('https://app.test/en/dashboard');
  expect(await locationOf('redirect=/%5Cevil.test&fallback=/en/auth/login')).toBe('https://app.test/en/auth/login');
  expect(await locationOf('redirect=/%09/evil.test&fallback=/%5Cevil.test')).toMatch(/^https:\/\/app\.test\/\w\w\/auth\/login$/);
});
