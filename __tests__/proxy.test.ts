import {NextRequest} from 'next/server';
import {describe, expect, it} from 'vitest';
import {config, proxy} from '../proxy';

const visit = (path: string, signedIn = false) =>
  proxy(new NextRequest(`https://app.test${path}`, {headers: signedIn ? {cookie: 'worf_access_token=t'} : {}}));
const target = (path: string, signedIn = false) => visit(path, signedIn).headers.get('location');

describe('proxy', () => {
  it('leaves the API routes alone, they answer 401 themselves', () => {
    expect(visit('/api/proxy/v1/user/me').headers.get('x-middleware-next')).toBe('1');
    expect(target('/api/files/1/preview')).toBeNull();
  });

  it('adds the locale to an address without one', () => {
    expect(target('/dashboard')).toBe('https://app.test/hu/dashboard');
  });

  it.each(['/hu', '/hu/dashboard', '/en/groups/1', '/en/sharedstuff'])('asks a visitor to sign in on %s', (path) => {
    expect(target(path)).toBe(`https://app.test/${path.split('/')[1]}/auth/login`);
  });

  it.each(['/hu/auth/login', '/en/auth/forgot-password', '/hu/shared/abc'])('lets a visitor see %s', (path) => {
    expect(target(path)).toBeNull();
  });

  it.each(['/hu/auth/login', '/en/auth/register/'])('sends a signed-in user from %s to the dashboard', (path) => {
    expect(target(path, true)).toBe(`https://app.test/${path.split('/')[1]}/dashboard`);
  });

  it.each(['/hu/dashboard', '/hu/shared/abc', '/en/auth/reset-password'])('lets a signed-in user see %s', (path) => {
    expect(target(path, true)).toBeNull();
  });

  it('runs for pages, but not for static files', () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(matcher.test('/hu/dashboard')).toBe(true);
    expect(matcher.test('/_next/static/a')).toBe(false);
    expect(matcher.test('/icons/a.png')).toBe(false);
  });
});
