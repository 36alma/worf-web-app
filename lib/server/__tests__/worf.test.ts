import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {startUpstream, unreachableUrl, type Upstream} from '@/test/upstreamServer';
import {callWorfApi} from '../worf';

const JSON_TYPE = {'content-type': 'application/json'};

describe('callWorfApi', () => {
  let upstream: Upstream;

  beforeEach(async () => {
    upstream = await startUpstream({headers: JSON_TYPE, body: '{"ok":true}'});
    vi.stubEnv('WORF_API_URL', upstream.url);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await upstream.close();
  });

  it('posts the body with the device type, and the token as Bearer', async () => {
    const result = await callWorfApi('/v1/user/me', {body: {name: 'Árvíztűrő'}, token: 't-1'});

    expect(result).toEqual({status: 200, data: {ok: true}});
    expect(upstream.requests).toHaveLength(1);
    const [request] = upstream.requests;
    expect(request).toMatchObject({method: 'POST', url: '/v1/user/me'});
    expect(JSON.parse(request.body)).toEqual({name: 'Árvíztűrő', device_type: 'web', Bearer: 't-1'});
    // Counted in bytes: with the length in characters the accented letters would cut the body short.
    expect(request.headers['content-length']).toBe(String(Buffer.byteLength(request.body)));
  });

  it('sends no Bearer without a token, and takes the method and the query', async () => {
    await callWorfApi('/v1/items', {method: 'GET', query: new URLSearchParams({page: '2'})});
    expect(upstream.requests[0]).toMatchObject({method: 'GET', url: '/v1/items?page=2'});
    expect(JSON.parse(upstream.requests[0].body)).toEqual({device_type: 'web'});
  });

  it('passes an error status through with its body', async () => {
    upstream.answer = {status: 403, headers: JSON_TYPE, body: '{"detail":"no"}'};
    await expect(callWorfApi('/v1/x')).resolves.toEqual({status: 403, data: {detail: 'no'}});
  });

  it.each([
    ['an object', '{"a":"}\\"{"} trailing', {a: '}"{'}],
    ['an array', '[{"a":1}]<br>', [{a: 1}]]
  ])('keeps %s that has garbage after it', async (_name, body, data) => {
    upstream.answer = {headers: JSON_TYPE, body};
    await expect(callWorfApi('/v1/x')).resolves.toEqual({status: 200, data});
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('trailing garbage'));
  });

  it.each([
    ['is no JSON at all', 'oops'],
    ['never closes', '{"a":1'],
    ['closes, but is not valid', '{a:1} x']
  ])('answers an empty object when the body %s', async (_name, body) => {
    upstream.answer = {headers: JSON_TYPE, body};
    await expect(callWorfApi('/v1/x')).resolves.toEqual({status: 200, data: {}});
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('reads JSON that is labelled as text, and leaves real text alone', async () => {
    upstream.answer = {headers: {'content-type': 'text/plain'}, body: ' {"a":1} '};
    await expect(callWorfApi('/v1/x')).resolves.toMatchObject({data: {a: 1}});
    upstream.answer = {headers: {'content-type': 'text/plain'}, body: 'hello'};
    await expect(callWorfApi('/v1/x')).resolves.toMatchObject({data: {}});
  });

  it('rejects when the API is not configured or not reachable', async () => {
    vi.stubEnv('WORF_API_URL', await unreachableUrl());
    await expect(callWorfApi('/v1/x')).rejects.toThrow(/ECONNREFUSED/);
    vi.stubEnv('WORF_API_URL', '');
    await expect(callWorfApi('/v1/x')).rejects.toThrow('WORF_API_URL is not configured');
  });
});
