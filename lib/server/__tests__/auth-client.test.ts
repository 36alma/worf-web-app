import {afterEach, describe, expect, it, vi} from 'vitest';
import {getAuthClientPayload} from '../auth-client';

describe('getAuthClientPayload', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('builds the client part of a token request, for a password sign-in unless told otherwise', () => {
    vi.stubEnv('WORF_CLIENT_ID', 'id');
    vi.stubEnv('WORF_CLIENT_SECRET', 'secret');
    expect(getAuthClientPayload()).toEqual({grant_type: 'password', client_id: 'id', client_secret: 'secret'});
    expect(getAuthClientPayload('refresh_token')).toMatchObject({grant_type: 'refresh_token'});
  });

  it.each([
    ['', 'secret'],
    ['id', '']
  ])('gives nothing when half of the credentials is missing (%j, %j)', (id, secret) => {
    vi.stubEnv('WORF_CLIENT_ID', id);
    vi.stubEnv('WORF_CLIENT_SECRET', secret);
    expect(getAuthClientPayload()).toBeNull();
  });
});
