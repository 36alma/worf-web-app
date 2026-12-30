import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {startUpstream, unreachableUrl, type Upstream} from '@/test/upstreamServer';
import {POST} from '../route';

describe('POST /api/files/shared/[token]', () => {
  let upstream: Upstream;
  const open = (body?: string, token = 'tok') =>
    POST(new NextRequest('http://app.test/api/files/shared/x', {method: 'POST', body}), {params: Promise.resolve({token})});

  beforeEach(async () => {
    upstream = await startUpstream({status: 302, headers: {location: 'https://storage.test/f'}});
    vi.stubEnv('WORF_API_URL', upstream.url);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await upstream.close();
  });

  it('answers with the address of the file', async () => {
    const response = await open('{}', 'a/b');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({redirectUrl: 'https://storage.test/f'});
    expect(upstream.requests[0]).toMatchObject({method: 'GET', url: '/v1/files/shared/a%2Fb'});
    expect(upstream.requests[0].headers).not.toHaveProperty('x-share-password');
  });

  it('sends the password in a header, never in the address', async () => {
    await open('{"password":"titok"}');
    expect(upstream.requests[0].headers['x-share-password']).toBe('titok');
    expect(upstream.requests[0].url).not.toContain('titok');
  });

  it.each(['{"password":""}', '{"password":["a"]}', '{"password":12}', 'not json', undefined])(
    'sends no password for %j',
    async (body) => {
      expect((await open(body)).status).toBe(200);
      expect(upstream.requests[0].headers).not.toHaveProperty('x-share-password');
    }
  );

  it('gives the same answer for a wrong password, a dead link and an outage', async () => {
    const answers = [];
    for (const status of [401, 404, 500, 200]) {
      upstream.answer = {status, body: `reason ${status}`};
      answers.push(await open('{}'));
    }
    vi.stubEnv('WORF_API_URL', await unreachableUrl());
    answers.push(await open('{}'));
    for (const answer of answers) {
      expect(answer.status).toBe(404);
      await expect(answer.json()).resolves.toEqual({detail: 'Link is no longer valid.'});
    }
  });

  it('answers 500 when the API is not configured', async () => {
    vi.stubEnv('WORF_API_URL', '');
    expect((await open('{}')).status).toBe(500);
  });
});
