import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {startUpstream, type Upstream} from '@/test/upstreamServer';

const {getServerAccessToken} = vi.hoisted(() => ({getServerAccessToken: vi.fn()}));
vi.mock('@/lib/utils/cookies', () => ({getServerAccessToken}));

import * as route from '../route';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

describe('the proxy to the Worf API', () => {
  let upstream: Upstream;

  const call = (method: Method, path: string, body?: string, headers: Record<string, string> = {}) =>
    route[method](new NextRequest(`http://localhost:3000/api/proxy/${path}`, {method, body, headers}), {
      params: Promise.resolve({path: path.split('?')[0].split('/')})
    });
  const sent = () => {
    const request = upstream.requests[upstream.requests.length - 1];
    return {...request, body: JSON.parse(request.body) as unknown};
  };

  beforeEach(async () => {
    upstream = await startUpstream({headers: {'content-type': 'application/json'}, body: '{}'});
    vi.stubEnv('WORF_API_URL', upstream.url);
    getServerAccessToken.mockResolvedValue('tok');
    for (const level of ['error', 'warn', 'info'] as const) vi.spyOn(console, level).mockImplementation(() => {});
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await upstream.close();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)('forwards %s', async (method) => {
    expect((await call(method, 'v1/task/get', '{"a":1}')).status).toBe(200);
    expect(sent()).toMatchObject({method, url: '/v1/task/get', body: {a: 1, Bearer: 'tok'}});
  });

  it('adds the version when the path has none', async () => {
    await call('POST', 'task/get', '{}');
    expect(sent().url).toBe('/v1/task/get');
  });

  it('puts the query of a GET into its body too', async () => {
    await call('GET', 'v1/user/prealluser?limit=5&q=None&role=null&id=a&id=b&id=c');
    expect(sent()).toMatchObject({
      method: 'GET',
      url: '/v1/user/prealluser?limit=5&q=None&role=null&id=a&id=b&id=c',
      body: {limit: '5', q: null, role: null, id: ['a', 'b', 'c'], Bearer: 'tok'}
    });
  });

  it.each(['v1/group/permission', 'v1/user/permission'])('asks for %s with the GET that the backend expects', async (path) => {
    await call('POST', path, '{"group_id":"abc%3D"}');
    expect(sent()).toMatchObject({method: 'GET', body: {group_id: 'abc='}});
  });

  it.each(['v1/files/trash', 'v1/folders/trash'])('sends the token of %s in the header only', async (path) => {
    await call('GET', path);
    expect(sent().body).toEqual({});
    expect(sent().headers.authorization).toBe('Bearer tok');
  });

  it('sends an empty object in place of a body that is no JSON', async () => {
    await call('POST', 'v1/task/get', 'nonsense');
    expect(sent().body).toEqual({Bearer: 'tok'});
  });

  it('names the address of the client, as far as it is known', async () => {
    await call('POST', 'v1/x', '{}', {'x-forwarded-for': '10.0.0.1'});
    expect(sent().headers['x-forwarded-for']).toBe('10.0.0.1');
    await call('POST', 'v1/x', '{}', {'cf-connecting-ip': '10.0.0.2'});
    expect(sent().headers['x-forwarded-for']).toBe('10.0.0.2');
    await call('POST', 'v1/x', '{}');
    expect(sent().headers['x-forwarded-for']).toBe('127.0.0.1');
  });

  it('does not leave the public API', async () => {
    const response = await route.POST(new NextRequest('http://localhost:3000/api/proxy/x', {method: 'POST'}), {
      params: Promise.resolve({path: ['v1', '..', 'internal']})
    });
    expect(response.status).toBe(404);
    expect(upstream.requests).toEqual([]);
  });

  it('says so when it has no backend', async () => {
    vi.stubEnv('WORF_API_URL', '');
    expect((await call('POST', 'v1/x', '{}')).status).toBe(500);
  });

  it('rejects when the backend is gone', async () => {
    await upstream.close();
    await expect(call('POST', 'v1/x', '{}')).rejects.toThrow(/ECONNREFUSED/);
  });

  describe('the answer', () => {
    const answer = async (body: string, contentType = 'application/json', status = 200, headers = {}) => {
      upstream.answer = {status, body, headers: {'content-type': contentType, ...headers}};
      return call('POST', 'v1/x', '{}');
    };

    it.each([
      ['{"a":1} trailing', '{"a":1}'],
      ['[{"a":"}\\"]"}]{"b":2}', '[{"a":"}\\"]"}]']
    ])('is cut to its first JSON value: %s', async (body, text) => {
      const response = await answer(body);
      expect(await response.text()).toBe(text);
      expect(response.headers.get('content-type')).toBe('application/json');
    });

    it.each(['{"a":', '{nonsense}', 'oops'])('is plain text when it only claims to be JSON: %s', async (body) => {
      const response = await answer(body);
      expect(await response.text()).toBe(body);
      expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    });

    it('never runs as a page', async () => {
      const response = await answer('<script>alert(1)</script>', 'text/html');
      expect(response.headers.get('content-type')).not.toContain('html');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    });

    it('does not give the token back in an error', async () => {
      getServerAccessToken.mockResolvedValue('tok-secret');
      const response = await answer('{"input":"tok-secret"}', 'application/json', 400);
      expect(response.status).toBe(400);
      expect(await response.text()).not.toContain('tok-secret');
    });

    it('names the scope that the token lacks', async () => {
      const challenge = {'www-authenticate': 'Bearer error="insufficient_scope", scope="task.read"'};
      const response = await answer('{"detail":"no"}', 'application/json', 403, challenge);
      expect(response.headers.get('www-authenticate')).toBe(challenge['www-authenticate']);
      expect(await response.json()).toEqual({detail: 'no', error: 'insufficient_scope', required_scope: 'task.read'});
      const bare = await answer('forbidden', 'text/plain', 403, {'www-authenticate': 'Bearer error="insufficient_scope"'});
      expect(await bare.json()).toEqual({error: 'insufficient_scope'});
    });

    it('leaves any other 403 as it is', async () => {
      expect(await (await answer('{"detail":"no"}', 'application/json', 403)).json()).toEqual({detail: 'no'});
    });
  });
});
