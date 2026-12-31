import {EventEmitter} from 'node:events';
import {NextRequest} from 'next/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {httpRequest, getServerAccessToken} = vi.hoisted(() => ({
  httpRequest: vi.fn(),
  getServerAccessToken: vi.fn()
}));

vi.mock('node:http', () => ({request: httpRequest}));
vi.mock('node:https', () => ({request: vi.fn()}));
vi.mock('@/lib/utils/cookies', () => ({getServerAccessToken}));

import {POST} from '../route';

type Upstream = {status: number; body: unknown};

// Fakes node:http so each upstream call records its headers/body and answers `upstream`.
const mockUpstream = (upstream: Upstream) => {
  const sent: {headers: Record<string, string>; body: Record<string, unknown>}[] = [];
  httpRequest.mockImplementation((options: {headers: Record<string, string>}, onResponse: (res: EventEmitter) => void) => {
    let written = '';
    return {
      on: vi.fn(),
      write: (chunk: string) => {
        written += chunk;
      },
      end: () => {
        sent.push({headers: options.headers, body: JSON.parse(written)});
        const res = Object.assign(new EventEmitter(), {statusCode: upstream.status, headers: {'content-type': 'application/json'}});
        onResponse(res);
        res.emit('data', Buffer.from(JSON.stringify(upstream.body)));
        res.emit('end');
      }
    };
  });
  return sent;
};

const castVote = () =>
  POST(
    new NextRequest('http://localhost:3000/api/proxy/v1/vote/cast', {
      method: 'POST',
      body: JSON.stringify({group_id: 'g1', poll_id: 'p1', option_ids: ['o1']})
    }),
    {params: Promise.resolve({path: ['v1', 'vote', 'cast']})}
  );

describe('POST /api/proxy/v1/vote/cast', () => {
  const originalEnv = {...process.env};

  beforeEach(() => {
    process.env = {...originalEnv, WORF_API_URL: 'http://api.test'};
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = {...originalEnv};
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('forwards the session token in the body and the Authorization header', async () => {
    getServerAccessToken.mockResolvedValue('access-1');
    const sent = mockUpstream({status: 200, body: {}});

    const response = await castVote();

    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({group_id: 'g1', poll_id: 'p1', option_ids: ['o1'], Bearer: 'access-1'});
    expect(sent[0].headers.Authorization).toBe('Bearer access-1');
  });

  // No special casing: without the access cookie the backend itself refuses with 401 ("Bearer token kötelező."),
  // which the client's refresh-and-retry interceptor handles.
  it('passes the backend 401 through when the access token cookie has expired', async () => {
    getServerAccessToken.mockResolvedValue(undefined);
    const sent = mockUpstream({status: 401, body: {detail: 'Bearer token kötelező.'}});

    const response = await castVote();

    expect(response.status).toBe(401);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({group_id: 'g1', poll_id: 'p1', option_ids: ['o1']});
    expect(sent[0].headers.Authorization).toBeUndefined();
  });
});

describe('POST /api/proxy/v1/notification/inbox/count', () => {
  const originalEnv = {...process.env};

  beforeEach(() => {
    process.env = {...originalEnv, WORF_API_URL: 'http://api.test'};
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = {...originalEnv};
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  // An expired access cookie is routine (the token lives ~15 minutes): the upstream "body.Bearer missing" 422
  // becomes a 401 for the refresh interceptor, and is not reported as a backend error.
  it('turns the missing-Bearer 422 into a 401 without logging a backend error', async () => {
    getServerAccessToken.mockResolvedValue(undefined);
    mockUpstream({status: 422, body: {detail: [{type: 'missing', loc: ['body', 'Bearer'], msg: 'Field required', input: {}}]}});

    const response = await POST(
      new NextRequest('http://localhost:3000/api/proxy/v1/notification/inbox/count', {method: 'POST', body: '{}'}),
      {params: Promise.resolve({path: ['v1', 'notification', 'inbox', 'count']})}
    );

    expect(response.status).toBe(401);
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe('proxy hardening', () => {
  const originalEnv = {...process.env};
  const call = (path: string[]) =>
    POST(new NextRequest('http://localhost:3000/api/proxy/x', {method: 'POST', body: JSON.stringify({password: 'titok'})}), {
      params: Promise.resolve({path})
    });

  beforeEach(() => {
    process.env = {...originalEnv, WORF_API_URL: 'http://api.test'};
    getServerAccessToken.mockResolvedValue('access-1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = {...originalEnv};
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it.each([[['..', 'admin']], [['v1', '..', '..', 'admin']], [['%2e%2e', 'admin']], [['../admin']], [['..\\admin']], [['%2e%2e%2fadmin']], [['..%2fadmin']], [['a', '%252e%252e%255c..%2fadmin']], [['a%zz']]])(
    'does not call paths outside /v1: %j',
    async (path) => {
      const sent = mockUpstream({status: 200, body: {}});
      expect((await call(path)).status).toBe(404);
      expect(sent).toHaveLength(0);
    }
  );

  it('keeps the token out of the answer, and the echoed input out of the logs', async () => {
    mockUpstream({status: 422, body: {detail: [{loc: ['body', 'x'], msg: 'Field required', input: {password: 'titok', Bearer: 'access-1'}}]}});
    const response = await call(['v1', 'user', 'modify']);
    expect(await response.text()).not.toContain('access-1');
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('Field required');
    expect(logged).not.toMatch(/titok|access-1/);
  });

  it.each(['files', 'folders'])('logs only the status of a refused share of %s', async (kind) => {
    mockUpstream({status: 422, body: {detail: [{loc: ['body', 'x'], msg: 'Field required', input: {Bearer: 'access-1'}}]}});
    await call(['v1', kind, 'share', 'user', 'targets']);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('422');
    expect(logged).not.toMatch(/Field required|access-1/);
  });

  it('never answers with a type that a browser renders', async () => {
    httpRequest.mockImplementation((_options: unknown, onResponse: (res: EventEmitter) => void) => ({
      on: vi.fn(),
      write: vi.fn(),
      end: () => {
        const res = Object.assign(new EventEmitter(), {statusCode: 200, headers: {'content-type': 'text/html'}});
        onResponse(res);
        res.emit('data', Buffer.from('<script>alert(1)</script>'));
        res.emit('end');
      }
    }));
    const response = await call(['v1', 'user', 'me']);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
