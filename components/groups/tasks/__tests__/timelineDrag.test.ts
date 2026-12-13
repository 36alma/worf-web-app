import {describe, expect, it} from 'vitest';
import {computeDraft} from '../TimelineView';

const d = (day: number, hour = 12) => new Date(2026, 5, day, hour, 0, 0, 0);
const base = {start: d(10), end: d(14), hasDueAt: true};

describe('computeDraft', () => {
  it('bal szél húzása visszafelé csak a kezdést változtatja', () => {
    const next = computeDraft('resize-start', base, -3);
    expect(next.start).toEqual(d(7));
    expect(next.end).toEqual(base.end);
  });

  it('a kezdés nem léphet a zárás után', () => {
    const next = computeDraft('resize-start', base, 20);
    expect(next.start.getTime()).toBeLessThanOrEqual(base.end.getTime());
    expect(next.end).toEqual(base.end);
  });

  it('jobb szél húzása csak a zárást változtatja', () => {
    const next = computeDraft('resize-end', base, 2);
    expect(next.start).toEqual(base.start);
    expect(next.end).toEqual(d(16));
  });

  it('a zárás nem léphet a kezdés elé', () => {
    const next = computeDraft('resize-end', base, -20);
    expect(next.end.getTime()).toBeGreaterThanOrEqual(base.start.getTime());
  });

  it('középen húzva a hossz megmarad', () => {
    const next = computeDraft('move', base, -5);
    expect(next.end.getTime() - next.start.getTime()).toBe(base.end.getTime() - base.start.getTime());
    expect(next.start).toEqual(d(5));
  });

  it('határidő nélküli feladat jobb szélének húzása határidőt állít be', () => {
    const open = {start: d(10), end: d(11), hasDueAt: false};
    expect(computeDraft('resize-end', open, 0).hasDueAt).toBe(false);
    expect(computeDraft('resize-end', open, 3).hasDueAt).toBe(true);
  });
});
