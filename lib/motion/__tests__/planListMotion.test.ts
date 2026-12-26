import {describe, expect, it} from 'vitest';
import {diffIds, planListMotion} from '../planListMotion';

const ROW = 40;
/** Rows below each other, in the given order. */
const rows = (...ids: string[]) => new Map(ids.map((id, index) => [id, {x: 0, y: index * ROW}]));

describe('diffIds', () => {
  it('takes what appears for new and what disappears for removed', () => {
    expect(diffIds(['a', 'b'], ['new', 'a', 'b'])).toMatchObject({entered: ['new'], added: ['new'], left: [], removed: []});
    expect(diffIds(['a', 'b', 'c'], ['a', 'c'])).toMatchObject({left: ['b'], removed: ['b'], entered: [], added: []});
  });

  it('does not take the item that a deletion pulls up from the next page for a new one', () => {
    expect(diffIds(['a', 'b', 'c'], ['a', 'c', 'older'])).toEqual({entered: ['older'], added: [], left: ['b'], removed: ['b']});
  });

  it('does not take the item that a new one pushes to the next page for a removed one', () => {
    expect(diffIds(['a', 'b', 'c'], ['new', 'a', 'b'])).toEqual({entered: ['new'], added: ['new'], left: ['c'], removed: []});
  });

  it('pulls up at most as many items as have left', () => {
    expect(diffIds(['a', 'b'], ['a', 'c', 'd'])).toMatchObject({entered: ['c', 'd'], added: ['c'], left: ['b']});
  });
});

describe('planListMotion', () => {
  it('has nothing to do when the same items stay in place', () => {
    expect(planListMotion(rows('a', 'b'), rows('a', 'b'))).toMatchObject({kind: 'none', entered: [], left: [], moved: []});
    expect(planListMotion(rows(), rows()).kind).toBe('none');
  });

  it('tells a list that was empty from one whose items were all replaced', () => {
    expect(planListMotion(rows(), rows('a', 'b')).kind).toBe('appear');
    expect(planListMotion(rows('a', 'b'), rows('c', 'd')).kind).toBe('replace');
  });

  it('moves the items below a removed one from where they were', () => {
    const plan = planListMotion(rows('a', 'b', 'c'), rows('b', 'c'));
    expect(plan.kind).toBe('update');
    expect(plan.removed).toEqual(['a']);
    expect(plan.moved).toEqual([
      {id: 'b', dx: 0, dy: ROW},
      {id: 'c', dx: 0, dy: ROW}
    ]);
  });

  it('makes room for an inserted item', () => {
    const plan = planListMotion(rows('a', 'b'), rows('new', 'a', 'b'));
    expect(plan.kind).toBe('update');
    expect(plan.added).toEqual(['new']);
    expect(plan.moved.map((move) => move.dy)).toEqual([-ROW, -ROW]);
  });

  it('treats the last item leaving as an update, not as a replacement', () => {
    expect(planListMotion(rows('a'), rows())).toMatchObject({kind: 'update', removed: ['a'], moved: []});
  });

  it('ignores shifts too small to see', () => {
    const plan = planListMotion(new Map([['a', {x: 0, y: 0.4}]]), new Map([['a', {x: 0, y: 0}]]));
    expect(plan.kind).toBe('none');
  });
});
