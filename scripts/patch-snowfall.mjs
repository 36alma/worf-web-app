#!/usr/bin/env node
// Runs after every `npm install`. In snowfall-dom a snowball that reaches its largest size only stops growing, and the
// library has no option for anything else. This makes it fall apart there, with the library's own splat.
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const DIST = new URL('../node_modules/snowfall-dom/dist/', import.meta.url);

/** The end of the function that adds the snow a ball is rolled through: `n` is the ball. */
const GATHER = 'De(n,u,i,y,Math.max(2,n.r*.6/u.scale))';
/** `ke` is the largest radius, `oe` turns a ball into a puff of snow. */
const FALL_APART = ',n.r>=ke&&oe(n,n.x,n.y,0)';

const name = readdirSync(DIST).find((file) => /^snowballs-.*\.js$/.test(file));
const file = fileURLToPath(new URL(name ?? 'snowballs.js', DIST));
const code = readFileSync(file, 'utf8');

if (!code.includes(GATHER + FALL_APART)) {
  if (code.split(GATHER).length !== 2) {
    throw new Error(`snowfall-dom has changed, and ${file} no longer has the code to patch. Update scripts/patch-snowfall.mjs.`);
  }
  writeFileSync(file, code.replace(GATHER, GATHER + FALL_APART));
}
