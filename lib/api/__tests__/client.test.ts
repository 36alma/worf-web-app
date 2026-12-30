// @vitest-environment jsdom
import axios, {AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig} from 'axios';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {logout} from '../auth';
import apiClient from '../client';

type Reply = {status: number; data?: unknown};

/** Answers in place of the network, and fails like axios does on an error status. */
const answering = (reply: (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>): AxiosAdapter =>
  async (config) => {
    const {status, data = {}} = await reply(config);
    const response = {status, data, statusText: '', headers: {}, config};
    if (status >= 400) throw new AxiosError(`status ${status}`, 'ERR', config, null, response);
    return response;
  };

describe('apiClient', () => {
  const originals = [apiClient.defaults.adapter, axios.defaults.adapter];
  let api: ReturnType<typeof vi.fn<(config: InternalAxiosRequestConfig) => Reply | Promise<Reply>>>;
  let refresh: ReturnType<typeof vi.fn<(config: InternalAxiosRequestConfig) => Reply | Promise<Reply>>>;

  beforeEach(() => {
    api = vi.fn(() => ({status: 200}));
    refresh = vi.fn(() => ({status: 200}));
    apiClient.defaults.adapter = answering(api);
    axios.defaults.adapter = answering(refresh);
    // jsdom cannot navigate, and only says so.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    [apiClient.defaults.adapter, axios.defaults.adapter] = originals;
    sessionStorage.clear();
    document.cookie = 'client_ip=; max-age=0';
    vi.restoreAllMocks();
  });

  describe('x-forwarded-for', () => {
    const sentAddress = async () => {
      await apiClient.get('/v1/x');
      return api.mock.lastCall?.[0].headers['x-forwarded-for'];
    };
    it('is the host, unless a cookie, or before that the session, knows better', async () => {
      expect(await sentAddress()).toBe('localhost');
      document.cookie = 'client_ip=10.0.0.1%20';
      expect(await sentAddress()).toBe('10.0.0.1');
      sessionStorage.setItem('worf_client_ip', ' 10.0.0.2 ');
      expect(await sentAddress()).toBe('10.0.0.2');
    });
  });

  it('goes through the proxy of the app', async () => {
    await apiClient.post('/v1/x', {a: 1});
    expect(api.mock.lastCall?.[0]).toMatchObject({baseURL: '/api/proxy', url: '/v1/x', data: '{"a":1}'});
  });

  it('refreshes an expired session and sends the request again', async () => {
    api.mockReturnValueOnce({status: 401}).mockReturnValueOnce({status: 200, data: 'fine'});
    await expect(apiClient.post('/v1/x', {a: 1})).resolves.toMatchObject({data: 'fine'});
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls[0][0].url).toBe('/api/auth/token');
    expect(api.mock.calls.map(([{data}]) => data)).toEqual(['{"a":1}', '{"a":1}']);
  });

  it('refreshes once for requests that fail together', async () => {
    let finish: (reply: Reply) => void = () => undefined;
    refresh.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const tried = new Set<string | undefined>();
    api.mockImplementation(({url}) => {
      if (tried.has(url)) return {status: 200, data: url};
      tried.add(url);
      return {status: 401};
    });

    const requests = Promise.all(['/a', '/b', '/c'].map((url) => apiClient.get(url)));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    finish({status: 200});

    expect((await requests).map(({data}) => data)).toEqual(['/a', '/b', '/c']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not ask again and again when the new session is refused too', async () => {
    api.mockReturnValue({status: 401});
    await expect(apiClient.get('/v1/x')).rejects.toMatchObject({response: {status: 401}});
    expect(api).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('rejects every waiting request when the session cannot be refreshed, and can try again later', async () => {
    api.mockReturnValue({status: 401});
    refresh.mockReturnValue({status: 403});
    const results = await Promise.allSettled([apiClient.get('/a'), apiClient.get('/b')]);
    expect(results.map(({status}) => status)).toEqual(['rejected', 'rejected']);
    const before = refresh.mock.calls.length;
    await expect(apiClient.get('/c')).rejects.toBeDefined();
    expect(refresh.mock.calls.length).toBe(before + 1);
  });

  it('tells a missing scope from a missing permission', async () => {
    api.mockReturnValue({status: 403, data: {error: 'insufficient_scope', required_scope: 'task.read'}});
    await expect(apiClient.get('/a')).rejects.toMatchObject({isInsufficientScope: true, requiredScope: 'task.read'});
    api.mockReturnValue({status: 403, data: {detail: 'no'}});
    const error = await apiClient.get('/a').catch((reason: unknown) => reason);
    expect(error).not.toHaveProperty('isInsufficientScope');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('signs out through its own route, with the cookies', async () => {
    await logout();
    expect(refresh.mock.calls[0][0]).toMatchObject({url: '/api/auth/logout', method: 'post', withCredentials: true});
  });
});

describe('apiClient on the server', () => {
  it('needs the whole address of the app, and names no address of a client', async () => {
    vi.resetModules();
    vi.stubGlobal('window', undefined);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.test');
    const {default: serverClient} = await import('../client');
    let sent: InternalAxiosRequestConfig | undefined;
    serverClient.defaults.adapter = answering((config) => {
      sent = config;
      return {status: 200};
    });
    await serverClient.get('/v1/x');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect(sent?.baseURL).toBe('https://app.test/api/proxy');
    expect(sent?.headers['x-forwarded-for']).toBeUndefined();
  });
});
