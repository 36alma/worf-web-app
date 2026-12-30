import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

interface Rule {
  matcher: RegExp | ((input: object) => unknown);
  method?: string;
  handler: object;
}
interface Options {
  precacheEntries: unknown;
  runtimeCaching: Rule[];
  fallbacks: {entries: {url: string; matcher: (input: object) => boolean}[]};
}

const serwist = vi.hoisted(() => ({options: [] as unknown[], addEventListeners: vi.fn()}));
vi.mock('serwist', async (importActual) => ({
  ...(await importActual<typeof import('serwist')>()),
  Serwist: class {
    constructor(options: unknown) {
      serwist.options.push(options);
    }
    addEventListeners = serwist.addEventListeners;
  }
}));

describe('service worker', () => {
  let options: Options;
  let NetworkOnly: new () => object;

  beforeEach(async () => {
    vi.resetModules();
    serwist.options.length = 0;
    serwist.addEventListeners.mockClear();
    // The default rules of @serwist/next only cache in production.
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('self', {__SW_MANIFEST: [{url: '/a.js', revision: '1'}], location: new URL('https://app.test')});
    ({NetworkOnly} = await import('serwist'));
    await import('../sw');
    options = serwist.options[0] as Options;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('starts with the files of the build', () => {
    expect(options.precacheEntries).toEqual([{url: '/a.js', revision: '1'}]);
    expect(serwist.addEventListeners).toHaveBeenCalledTimes(1);
  });

  it.each(['GET', 'POST'])('never caches an API answer to a %s', (method) => {
    for (const address of ['https://app.test/api/proxy/v1/user/me', 'https://app.test/v1/user/me']) {
      const first = options.runtimeCaching.find(
        (rule) => (rule.method ?? 'GET') === method && rule.matcher instanceof RegExp && rule.matcher.test(address)
      );
      expect(first?.handler).toBeInstanceOf(NetworkOnly);
    }
  });

  it('puts the rules of the API before every rule that caches', () => {
    const firstCaching = options.runtimeCaching.findIndex(({handler}) => !(handler instanceof NetworkOnly));
    expect(firstCaching).toBe(4);
    const later = options.runtimeCaching.slice(4).filter(({matcher}) => matcher instanceof RegExp);
    expect(later.length).toBeGreaterThan(0);
    expect(later.some(({matcher}) => (matcher as RegExp).test('/api/proxy/test') || (matcher as RegExp).test('/v1/test'))).toBe(false);
  });

  it('shows the offline page instead of a page only', () => {
    const [{url, matcher}] = options.fallbacks.entries;
    expect(url).toBe('/~offline');
    expect(matcher({request: {destination: 'document'}})).toBe(true);
    expect(matcher({request: {destination: 'image'}})).toBe(false);
  });
});
