import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {startUpstream, unreachableUrl, type Upstream} from '@/test/upstreamServer';
import {GET} from '../route';

describe('GET /api/files/dl/[token]', () => {
  let upstream: Upstream;
  const get = (token = 'tok', headers: Record<string, string> = {}) =>
    GET(new NextRequest('http://app.test/api/files/dl/x', {headers}), {params: Promise.resolve({token})});

  beforeEach(async () => {
    upstream = await startUpstream({status: 307, headers: {location: 'https://storage.test/file?sig=1'}});
    vi.stubEnv('WORF_API_URL', upstream.url);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await upstream.close();
  });

  it('sends the browser on to the storage, with the same status', async () => {
    const response = await get('a/b', {'cf-connecting-ip': '10.0.0.2'});
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://storage.test/file?sig=1');
    expect(upstream.requests[0]).toMatchObject({method: 'GET', url: '/v1/files/dl/a%2Fb'});
    expect(upstream.requests[0].headers['x-forwarded-for']).toBe('10.0.0.2');
  });

  it('passes an error on', async () => {
    upstream.answer = {status: 410, headers: {'content-type': 'application/json'}, body: '{"detail":"expired"}'};
    const response = await get();
    expect(response.status).toBe(410);
    expect(response.headers.get('content-type')).toBe('application/json');
    await expect(response.json()).resolves.toEqual({detail: 'expired'});
  });

  it('never answers with a page', async () => {
    upstream.answer = {status: 200, headers: {'content-type': 'text/html'}, body: '<script>1</script>'};
    const response = await get();
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('fails when the API is not configured or not reachable', async () => {
    vi.stubEnv('WORF_API_URL', await unreachableUrl());
    await expect(get()).rejects.toThrow(/ECONNREFUSED/);
    vi.stubEnv('WORF_API_URL', '');
    expect((await get()).status).toBe(500);
  });
});
