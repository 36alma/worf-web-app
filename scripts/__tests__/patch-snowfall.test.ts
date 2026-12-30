import {execFile} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

const run = promisify(execFile);
const GATHER = 'De(n,u,i,y,Math.max(2,n.r*.6/u.scale))';
const PATCHED = `${GATHER},n.r>=ke&&oe(n,n.x,n.y,0)`;

describe('patch-snowfall', () => {
  let root: string;
  let library: string;
  const patch = () => run(process.execPath, [path.join(root, 'scripts/patch-snowfall.mjs')]);

  // The script looks for node_modules next to its own folder, so a copy of it never touches the real one.
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'patch-snowfall-'));
    const dist = path.join(root, 'node_modules/snowfall-dom/dist');
    library = path.join(dist, 'snowballs-abc123.js');
    await mkdir(dist, {recursive: true});
    await mkdir(path.join(root, 'scripts'));
    await copyFile(path.resolve(__dirname, '../patch-snowfall.mjs'), path.join(root, 'scripts/patch-snowfall.mjs'));
  });
  afterEach(() => rm(root, {recursive: true, force: true}));

  it('adds the change once, however often it runs', async () => {
    await writeFile(library, `a();${GATHER};b()`);
    await patch();
    expect(await readFile(library, 'utf8')).toBe(`a();${PATCHED};b()`);
    await patch();
    expect(await readFile(library, 'utf8')).toBe(`a();${PATCHED};b()`);
  });

  it.each([['is gone', 'a();b()'], ['stands there twice', `${GATHER};${GATHER}`]])(
    'fails and leaves the file alone when the code to patch %s',
    async (_name, code) => {
      await writeFile(library, code);
      await expect(patch()).rejects.toThrow(/snowfall-dom has changed/);
      expect(await readFile(library, 'utf8')).toBe(code);
    }
  );
});
