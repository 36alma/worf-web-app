import {describe, expect, it} from 'vitest';
import {rangeIds, resolveShortcut, selectionAfterClick, type ShortcutState} from '../selection';

const ids = ['a', 'b', 'c', 'd', 'e'];
const key = (k: string, extra: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({
  key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...extra
});
const state = (over: Partial<ShortcutState> = {}): ShortcutState => ({
  target: 'other', overlayOpen: false, entryCount: 5, selectedCount: 2, ...over
});

describe('selection', () => {
  it('Shift+katt tartományt jelöl, visszafelé is', () => {
    expect(rangeIds(ids, 'b', 'd')).toEqual(['b', 'c', 'd']);
    expect(rangeIds(ids, 'd', 'b')).toEqual(['b', 'c', 'd']);
    expect(rangeIds(ids, null, 'c')).toEqual(['c']);
    expect(rangeIds(ids, 'zz', 'c')).toEqual(['c']);
  });

  it('Shift+katt lecseréli, Ctrl+Shift+katt bővíti a kijelölést', () => {
    const base = {current: new Set(['a']), orderedIds: ids, anchorId: 'c', targetId: 'e'};
    expect([...selectionAfterClick({...base, shift: true, toggle: false})]).toEqual(['c', 'd', 'e']);
    expect([...selectionAfterClick({...base, shift: true, toggle: true})].sort()).toEqual(['a', 'c', 'd', 'e']);
  });

  it('Ctrl+katt egyenként kapcsol', () => {
    const base = {orderedIds: ids, anchorId: null, shift: false, toggle: true};
    const on = selectionAfterClick({...base, current: new Set(), targetId: 'b'});
    expect(on.has('b')).toBe(true);
    expect(selectionAfterClick({...base, current: on, targetId: 'b'}).has('b')).toBe(false);
  });
});

describe('resolveShortcut', () => {
  it('Ctrl/Cmd+A mindet kijelöl, Esc töröl', () => {
    expect(resolveShortcut(key('a', {ctrlKey: true}), state())).toBe('selectAll');
    expect(resolveShortcut(key('A', {metaKey: true}), state({selectedCount: 0}))).toBe('selectAll');
    expect(resolveShortcut(key('Escape'), state())).toBe('clear');
    expect(resolveShortcut(key('Escape'), state({selectedCount: 0}))).toBeNull();
  });

  it('beviteli mezőben és szerkesztőben a böngésző viselkedése marad', () => {
    for (const k of [key('a', {ctrlKey: true}), key('Delete'), key('F2'), key('Escape'), key('Enter')]) {
      expect(resolveShortcut(k, state({target: 'typing'}))).toBeNull();
    }
  });

  it('nyitott dialógus mellett nem avatkozik be', () => {
    expect(resolveShortcut(key('Delete'), state({overlayOpen: true}))).toBeNull();
  });

  it('Delete töröl, F2 és Enter csak pontosan egy kijelölt elemnél', () => {
    expect(resolveShortcut(key('Delete'), state())).toBe('delete');
    expect(resolveShortcut(key('F2'), state())).toBeNull();
    expect(resolveShortcut(key('F2'), state({selectedCount: 1}))).toBe('rename');
    expect(resolveShortcut(key('Enter'), state({selectedCount: 1}))).toBe('open');
    expect(resolveShortcut(key('Enter'), state({selectedCount: 1, target: 'interactive'}))).toBeNull();
  });

  it('nincs üres lista esetén Ctrl+A-elfogás', () => {
    expect(resolveShortcut(key('a', {ctrlKey: true}), state({entryCount: 0}))).toBeNull();
  });
});
