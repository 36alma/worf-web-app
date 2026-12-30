import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {startUpstream, unreachableUrl, type Upstream} from '@/test/upstreamServer';
import {ALLOWED_IMAGE_CONTENT_TYPES, fetchUpstreamBinary} from '../rawBinaryProxy';

describe('fetchUpstreamBinary', () => {
  let upstream: Upstream;

  beforeEach(async () => {
    upstream = await startUpstream();
  });
  afterEach(() => upstream.close());

  it('hands over the bytes unchanged, even those that are no valid UTF-8', async () => {
    const bytes = Buffer.from([0x52, 0x49, 0xff, 0xfe, 0x00, 0x80, 0xc3]);
    upstream.answer = {headers: {'content-type': 'image/webp', 'cache-control': 'private'}, body: bytes};

    const response = await fetchUpstreamBinary(new URL('/v1/files/1/preview?v=2', upstream.url), {Authorization: 'Bearer t'});

    expect(response).toMatchObject({status: 200, contentType: 'image/webp', cacheControl: 'private'});
    expect(response.body.equals(bytes)).toBe(true);
    expect(upstream.requests[0]).toMatchObject({method: 'GET', url: '/v1/files/1/preview?v=2'});
    expect(upstream.requests[0].headers.authorization).toBe('Bearer t');
  });

  it('falls back to a type no browser renders', async () => {
    const response = await fetchUpstreamBinary(new URL('/x', upstream.url));
    expect(response).toMatchObject({contentType: 'application/octet-stream', cacheControl: undefined});
  });

  it('rejects when the upstream is not reachable', async () => {
    await expect(fetchUpstreamBinary(new URL('/x', await unreachableUrl()))).rejects.toThrow(/ECONNREFUSED/);
  });

  it('does not allow image types that can carry script', () => {
    expect(ALLOWED_IMAGE_CONTENT_TYPES.has('image/png')).toBe(true);
    expect(ALLOWED_IMAGE_CONTENT_TYPES.has('image/svg+xml')).toBe(false);
  });
});
