import {readdirSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {beforeAll, describe, expect, it, vi} from 'vitest';

// The snowballs as installed, with the change of scripts/patch-snowfall.mjs in them.
const DIST = path.resolve(__dirname, '../../../node_modules/snowfall-dom/dist');

/** The library lets a ball grow to 22% of the shorter side of the window. */
const WINDOW = {width: 2000, height: 100};
const MAX_RADIUS = 22;
const SNOW_DEPTH = 10;
const CARD_WIDTH = 1600;
const CARD_TOP = 60;

type Pointer = {x: number; y: number; vx: number; vy: number; active: boolean};
type Snowballs = {
  grab: (x: number, y: number, cards: Map<unknown, unknown>) => boolean;
  holding: () => boolean;
  update: (dt: number, now: number, cards: Map<unknown, unknown>, pointer: Pointer, scroll: number, bounds: typeof WINDOW, burst: () => void) => void;
};

let createSnowballs: () => Snowballs;

beforeAll(async () => {
  const file = readdirSync(DIST).find((name) => /^snowballs-.*\.js$/.test(name))!;
  ({createSnowballs} = await import(/* @vite-ignore */ pathToFileURL(path.join(DIST, file)).href));
});

const snowyCard = () => {
  const columns = CARD_WIDTH / 2 + 1;
  const center = {cx: WINDOW.width / 2, cy: CARD_TOP + 20};
  return {
    el: {}, ...center, prevCx: center.cx, prevCy: center.cy, halfW: CARD_WIDTH / 2, halfH: 20, inset: 0,
    scale: 1, angle: 0, cos: 1, sin: 0, flat: true, leaving: false, alpha: 1, spans: null,
    cap: {span: CARD_WIDTH, frost: null, heights: new Float32Array(columns).fill(SNOW_DEPTH), limits: new Float32Array(columns).fill(SNOW_DEPTH)}
  };
};

/** Grabs the snow at the left end of a card and drags it to the right. */
const roll = (distance: number) => {
  const card = snowyCard();
  const cards = new Map([[card.el, card]]);
  const snowballs = createSnowballs();
  const crumbs = vi.fn();
  const pointer = {x: 250, y: CARD_TOP - SNOW_DEPTH, vx: 0, vy: 0, active: true};

  expect(snowballs.grab(pointer.x, pointer.y, cards)).toBe(true);
  for (let moved = 0, now = 0; moved < distance; moved += 5, now += 16) {
    pointer.x += 5;
    snowballs.update(0.016, now, cards, pointer, 0, WINDOW, crumbs);
  }
  return {snowballs, crumbs};
};

describe('snowballs', () => {
  it('stay in the hand while they are small', () => {
    const {snowballs, crumbs} = roll(60);
    expect(snowballs.holding()).toBe(true);
    expect(crumbs).not.toHaveBeenCalled();
  });

  it(`fall apart into crumbs when they reach the largest size (${MAX_RADIUS}px)`, () => {
    const {snowballs, crumbs} = roll(1200);
    expect(snowballs.holding()).toBe(false);
    expect(crumbs).toHaveBeenCalledTimes(1);
  });
});
