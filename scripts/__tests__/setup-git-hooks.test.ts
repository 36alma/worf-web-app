import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../setup-git-hooks.mjs');
// A hook that runs these tests hands its own repository down in GIT_* variables. They must not reach that one.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => name !== 'CI' && !name.startsWith('GIT_'))
) as NodeJS.ProcessEnv;

describe('setup-git-hooks', () => {
  let root: string;
  const git = async (...args: string[]) => (await run('git', args, {cwd: root, env})).stdout.trim();
  const setUp = (cwd = root, extra = {}) => run(process.execPath, [SCRIPT], {cwd, env: {...env, ...extra}});
  const hooksPath = () => git('config', '--local', '--default', '', 'core.hooksPath');

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'git-hooks-'));
  });
  afterEach(() => rm(root, {recursive: true, force: true}));

  it('turns the hooks of the repository on', async () => {
    await git('init');
    await setUp();
    expect(await hooksPath()).toBe('.githooks');
  });

  it('keeps hooks that are set up already, and does nothing in CI', async () => {
    await git('init');
    await setUp(root, {CI: 'true'});
    expect(await hooksPath()).toBe('');
    await git('config', 'core.hooksPath', 'mine');
    await setUp();
    expect(await hooksPath()).toBe('mine');
  });

  it('leaves a repository around the project alone', async () => {
    await git('init');
    const inner = path.join(root, 'app');
    await mkdir(inner);
    await setUp(inner);
    expect(await hooksPath()).toBe('');
  });

  it('does not break the installation without Git', async () => {
    await expect(setUp()).resolves.toMatchObject({stderr: ''});
    await expect(setUp(root, {PATH: '', Path: ''})).resolves.toMatchObject({stderr: ''});
  });
});
