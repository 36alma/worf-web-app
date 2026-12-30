import {existsSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import manifest from '../manifest';

describe('web app manifest', () => {
  it('has what a browser needs to offer the installation', () => {
    const {name, start_url, display, icons} = manifest();
    expect({name, start_url, display}).toEqual({name: 'WORF', start_url: '/', display: 'standalone'});
    expect(icons?.map(({sizes}) => sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });

  it('only names icons that exist', () => {
    for (const {src} of manifest().icons ?? []) {
      expect(existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
    }
  });
});
