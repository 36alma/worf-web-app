import {describe, expect, it} from 'vitest';
import {stableKeys} from '../stableKeys';

describe('stableKeys', () => {
  const byCreation = (item: {id: string; createdAt: string}) => item.createdAt;

  it('gives a row the same key after a refetch, though its encrypted id is a new one', () => {
    const before = stableKeys([{id: 'x1', createdAt: '10:00'}, {id: 'y1', createdAt: '09:00'}], byCreation);
    const after = stableKeys([{id: 'x2', createdAt: '10:00'}, {id: 'y2', createdAt: '09:00'}], byCreation);
    expect(after).toEqual(before);
  });

  it('numbers the repeats, so every key is unique', () => {
    const items = ['10:00', '10:00', '09:00', '10:00'].map((createdAt) => ({id: '', createdAt}));
    expect(stableKeys(items, byCreation)).toEqual(['10:00', '10:00#1', '09:00', '10:00#2']);
  });
});
