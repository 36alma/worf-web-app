import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createCookieJar} from './cookieJar';
import {startUpstream, type Upstream} from './upstreamServer';

const state = vi.hoisted(() => ({jar: undefined as unknown}));
vi.mock('next/headers', () => ({cookies: async () => state.jar}));

type Route = (request: NextRequest, context: {params: Promise<{fileId: string}>}) => Promise<Response>;

/** The contract that the preview and the thumbnail route share; only the upstream path differs. */
export const describeBinaryFileRoute = (kind: 'preview' | 'thumbnail', GET: Route) => {
  describe(`GET /api/files/[fileId]/${kind}`, () => {
    let upstream: Upstream;
    const get = (fileId = 'f1', headers: Record<string, string> = {}) =>
      GET(new NextRequest(`http://app.test/api/files/x/${kind}`, {headers}), {params: Promise.resolve({fileId})});

    beforeEach(async () => {
      upstream = await startUpstream({headers: {'content-type': 'image/webp'}, body: Buffer.from([1, 0xff, 2])});
      vi.stubEnv('WORF_API_URL', upstream.url);
      state.jar = createCookieJar({worf_access_token: 't1'});
    });
    afterEach(async () => {
      vi.unstubAllEnvs();
      await upstream.close();
    });

    it('serves the image bytes with the token of the session', async () => {
      const response = await get('f1', {'x-forwarded-for': '10.0.0.1'});
      expect(response.status).toBe(200);
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 0xff, 2]);
      expect(response.headers.get('content-type')).toBe('image/webp');
      expect(response.headers.get('cache-control')).toBe('private, max-age=86400');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(upstream.requests[0]).toMatchObject({url: `/v1/files/f1/${kind}`});
      expect(upstream.requests[0].headers).toMatchObject({authorization: 'Bearer t1', 'x-forwarded-for': '10.0.0.1'});
    });

    it('takes the caching the upstream asks for', async () => {
      upstream.answer = {headers: {'content-type': 'image/png', 'cache-control': 'no-store'}};
      expect((await get()).headers.get('cache-control')).toBe('no-store');
    });

    it.each(['text/html', 'image/svg+xml', 'text/html; image/png'])('never serves %s as such', async (type) => {
      upstream.answer = {headers: {'content-type': type}, body: '<script>1</script>'};
      expect((await get()).headers.get('content-type')).toBe('application/octet-stream');
    });

    it('passes on that the image is not ready yet', async () => {
      upstream.answer = {status: 202, body: '{"status":"pending"}'};
      const response = await get();
      expect(response.status).toBe(202);
      await expect(response.json()).resolves.toEqual({status: 'pending'});
    });

    it('serves an upstream error as JSON, whatever it claims to be', async () => {
      upstream.answer = {status: 404, headers: {'content-type': 'text/html'}, body: '<b>f1</b>'};
      const response = await get();
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toBe('application/json');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    });

    it('keeps the id inside its path segment', async () => {
      await get('../../admin?x=1');
      expect(upstream.requests[0].url).toBe(`/v1/files/..%2F..%2Fadmin%3Fx%3D1/${kind}`);
    });

    it('does not ask the API without a session or without an address', async () => {
      state.jar = createCookieJar();
      expect((await get()).status).toBe(401);
      vi.stubEnv('WORF_API_URL', '');
      expect((await get()).status).toBe(500);
      expect(upstream.requests).toHaveLength(0);
    });
  });
};
