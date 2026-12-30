// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {readClientToken, readForwardedFor, worfFetch} from '../worfCalendarClient';

const toast = vi.hoisted(() => ({error: vi.fn(), success: vi.fn()}));
vi.mock('react-hot-toast', () => ({default: toast}));

const fetchMock = vi.fn<typeof fetch>();
const answer = (body: string | null, status = 200) => fetchMock.mockResolvedValue(new Response(body, {status}));
const request = {path: '/v1/x', locale: 'hu'} as const;

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  for (const name of ['token', 'client_ip']) document.cookie = `${name}=; max-age=0`;
});

describe('what the browser knows', () => {
  it('is the token of the session, else the stored one, else the cookie', () => {
    expect(readClientToken()).toBe('');
    document.cookie = 'token=from%20cookie';
    expect(readClientToken()).toBe('from cookie');
    localStorage.setItem('access_token', ' stored ');
    expect(readClientToken()).toBe('stored');
    sessionStorage.setItem('token', 'session');
    expect(readClientToken()).toBe('session');
  });
  it('is the address of the session, else the cookie, else the host', () => {
    expect(readForwardedFor()).toBe('localhost');
    document.cookie = 'client_ip=10.0.0.1';
    expect(readForwardedFor()).toBe('10.0.0.1');
    sessionStorage.setItem('worf_client_ip', '10.0.0.2');
    expect(readForwardedFor()).toBe('10.0.0.2');
  });
  it('is nothing on the server', () => {
    vi.stubGlobal('window', undefined);
    expect([readClientToken(), readForwardedFor()]).toEqual(['', '127.0.0.1']);
  });
});

describe('worfFetch', () => {
  it('posts to the proxy and gives the answer', async () => {
    answer('{"a":1}');
    await expect(worfFetch({...request, body: {b: 2}, successMessage: 'done'})).resolves.toEqual({a: 1});
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/proxy/v1/x');
    expect(init).toMatchObject({method: 'POST', body: '{"b":2}', credentials: 'include', cache: 'no-store'});
    expect(Object.fromEntries(init?.headers as Headers)).toEqual({'content-type': 'application/json', 'x-forwarded-for': 'localhost'});
    expect(toast.success).toHaveBeenCalledWith('done');
  });
  it('reads an empty answer and one that is no JSON', async () => {
    answer('');
    await expect(worfFetch({...request, method: 'GET'})).resolves.toBeNull();
    expect(fetchMock.mock.lastCall?.[1]?.body).toBeUndefined();
    answer('fine');
    await expect(worfFetch(request)).resolves.toEqual({message: 'fine'});
    expect(toast.success).not.toHaveBeenCalled();
  });
  it.each([
    ['{"detail":"d","message":"m"}', 400, 'd'],
    ['{"detail":[],"message":"m","error":"e"}', 400, 'm'],
    ['{"error":"e"}', 400, 'e'],
    ['{}', 500, 'A művelet nem sikerült.'],
    ['{"detail":"d"}', 429, 'Túl sok kérés, kérjük várjon egy kicsit.']
  ])('fails on %s (%i) with "%s"', async (body, status, message) => {
    answer(body, status);
    await expect(worfFetch(request)).rejects.toMatchObject({name: 'WorfApiError', status, message, data: JSON.parse(body)});
    expect(toast.error).toHaveBeenCalledWith(message);
  });
  it('can leave the message to its caller', async () => {
    answer('{}', 404);
    await expect(worfFetch({...request, silentError: true})).rejects.toMatchObject({status: 404});
    expect(toast.error).not.toHaveBeenCalled();
  });
  it('sends a user without a session to sign in, and then back', async () => {
    const location = {pathname: '/hu/groups/g', search: '?tab=1', hostname: 'app.test', href: ''};
    vi.stubGlobal('window', {sessionStorage, localStorage, location});
    answer('{}', 401);
    await expect(worfFetch(request)).rejects.toMatchObject({status: 401});
    expect(location.href).toBe('/hu/auth/login?redirect=%2Fhu%2Fgroups%2Fg%3Ftab%3D1');
  });
});
