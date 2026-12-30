import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import path from 'node:path';
import {promisify} from 'node:util';
import {describe, expect, it} from 'vitest';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../register-oauth-client.mjs');
const ENV_URI = 'https://env.example/api/auth/oauth/callback';
const CLI_URI = 'https://cli.example/api/auth/oauth/callback';

// Exported variables win over .env files, so a developer's own .env cannot
// change the outcome, and an empty value counts as unset.
function register(args: string[], env: Record<string, string>) {
  return run(process.execPath, [SCRIPT, ...args], {
    env: {...process.env, WORF_API_URL: '', WORF_OAUTH_REDIRECT_URI: '', ...env}
  });
}

async function captureRegistration(args: string[], env: Record<string, string>) {
  let received = '';
  const server = createServer((req, res) => {
    req.on('data', (chunk) => (received += chunk));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({client_id: 'test-client'}));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const {port} = server.address() as AddressInfo;
    await register(args, {WORF_API_URL: `http://127.0.0.1:${port}`, ...env});
  } finally {
    server.close();
  }
  return JSON.parse(received);
}

describe('register-oauth-client', () => {
  it('does not print the redirect URI from the environment in a dry run', async () => {
    const {stdout, stderr} = await register(['--dry-run'], {WORF_OAUTH_REDIRECT_URI: ENV_URI});
    expect(stdout + stderr).not.toContain(ENV_URI);
    expect(stdout).toContain('(from WORF_OAUTH_REDIRECT_URI)');
  });

  it('prints a redirect URI given on the command line in a dry run', async () => {
    const {stdout} = await register(['--dry-run', '--redirect-uri', CLI_URI], {WORF_OAUTH_REDIRECT_URI: ENV_URI});
    expect(stdout).toContain(CLI_URI);
    expect(stdout).not.toContain(ENV_URI);
  });

  it('registers the real redirect URI from the environment', async () => {
    const payload = await captureRegistration([], {WORF_OAUTH_REDIRECT_URI: ENV_URI});
    expect(payload.redirect_uris).toEqual([ENV_URI]);
  });

  it('prefers the command line over the environment when registering', async () => {
    const payload = await captureRegistration(['--redirect-uri', CLI_URI], {WORF_OAUTH_REDIRECT_URI: ENV_URI});
    expect(payload.redirect_uris).toEqual([CLI_URI]);
  });
});
