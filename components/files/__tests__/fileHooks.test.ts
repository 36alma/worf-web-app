// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import type {TouchEvent} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {entryKey, getEntryDateIso, getEntryName, toFileEntries, toFolderEntries} from '../entryTypes';
import {classifyTarget, rangeIds, resolveShortcut} from '../selection';
import {useFilesShortcuts} from '../useFilesShortcuts';
import {useLongPress} from '../useLongPress';

const listGroupShares = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/files', () => ({listGroupShares}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('useFileGroupNames', () => {
  let useFileGroupNames: typeof import('../useFileGroupNames').useFileGroupNames;
  const shares = (...names: string[]) => ({data: {groups: names.map((group_name) => ({group_name}))}});
  const file = (id: string, key = id) => ({id, key});

  beforeEach(async () => {
    // Its cache lives as long as the module.
    vi.resetModules();
    listGroupShares.mockReset();
    ({useFileGroupNames} = await import('../useFileGroupNames'));
  });

  it('asks once for each file', async () => {
    listGroupShares.mockImplementation(async (id: string) => shares(`group of ${id}`));
    const files = ['a', 'b', 'c', 'd'].map((id) => file(id));
    const {result} = renderHook(() => useFileGroupNames(files, true));
    await waitFor(() => expect(Object.keys(result.current)).toHaveLength(4));
    expect(result.current.a).toEqual(['group of a']);
    renderHook(() => useFileGroupNames(files, true));
    expect(listGroupShares).toHaveBeenCalledTimes(4);
  });

  it('shows the known names of a file until those of its new id arrive', async () => {
    listGroupShares.mockResolvedValueOnce(shares('G')).mockReturnValueOnce(new Promise(() => undefined));
    const {result, rerender} = renderHook((id: string) => useFileGroupNames([file(id, 'same')], true), {initialProps: 'old'});
    await waitFor(() => expect(result.current).toEqual({old: ['G']}));
    rerender('new');
    expect(result.current).toEqual({new: ['G']});
    expect(listGroupShares).toHaveBeenLastCalledWith('new');
  });

  it('takes a file it may not ask about as shared with nobody', async () => {
    listGroupShares.mockRejectedValue({response: {status: 403}});
    const {result} = renderHook(() => useFileGroupNames([file('a')], true));
    await waitFor(() => expect(result.current).toEqual({a: []}));
  });

  it('stops for a minute when there were too many requests', async () => {
    listGroupShares.mockRejectedValue({status: 429});
    const files = Array.from({length: 9}, (_, i) => file(`f${i}`));
    const {result} = renderHook(() => useFileGroupNames(files, true));
    await waitFor(() => expect(listGroupShares).toHaveBeenCalledTimes(3));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(listGroupShares).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual({});
  });

  it('asks nothing when switched off', () => {
    renderHook(() => useFileGroupNames([file('a')], false));
    expect(listGroupShares).not.toHaveBeenCalled();
  });
});

describe('useFilesShortcuts', () => {
  const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
    const event = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...init});
    target.dispatchEvent(event);
    return event;
  };
  const render = (selectedCount: number) => {
    const onAction = vi.fn();
    const view = renderHook((selected: number) => useFilesShortcuts({entryCount: 3, selectedCount: selected, onAction}), {initialProps: selectedCount});
    return {onAction, ...view};
  };

  it('runs the action of the key in place of what the browser does', () => {
    const {onAction, rerender, unmount} = render(0);
    expect(press('a', {ctrlKey: true}).defaultPrevented).toBe(true);
    expect(press('Delete').defaultPrevented).toBe(false);
    rerender(2);
    press('Delete');
    expect(onAction.mock.calls).toEqual([['selectAll'], ['delete']]);
    unmount();
    press('Delete');
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('leaves the keyboard to text fields, dialogs and what was handled already', () => {
    const {onAction} = render(2);
    document.body.innerHTML = '<input>';
    press('Delete', {}, document.querySelector('input')!);
    press('Delete', {isComposing: true});
    document.body.innerHTML = '<div role="dialog"></div>';
    press('Delete');
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe('classifyTarget', () => {
  it.each([
    ['<textarea>', 'typing'], ['<input type="text">', 'typing'], ['<div contenteditable="true">', 'typing'], ['<div role="combobox">', 'typing'],
    ['<input type="checkbox">', 'interactive'], ['<button>', 'interactive'], ['<li data-entry-id="1">', 'interactive'], ['<div>', 'other']
  ])('%s is %s', (html, kind) => {
    document.body.innerHTML = html;
    expect(classifyTarget(document.body.firstElementChild)).toBe(kind);
  });
  it('is other for the window', () => {
    expect([classifyTarget(window), classifyTarget(null)]).toEqual(['other', 'other']);
  });
});

it('no shortcut is taken from the browser by accident', () => {
  const state = {target: 'other', overlayOpen: false, entryCount: 2, selectedCount: 1} as const;
  const none = {ctrlKey: false, metaKey: false, shiftKey: false, altKey: false};
  for (const event of [{...none, key: 'c', ctrlKey: true}, {...none, key: 'Delete', shiftKey: true}, {...none, key: 'x'}, {...none, key: 'F2', altKey: true}]) {
    expect(resolveShortcut(event, state)).toBeNull();
  }
  expect(rangeIds(['a'], 'a', 'gone')).toEqual([]);
});

describe('useLongPress', () => {
  const touch = (x: number, y = 0) => ({touches: [{clientX: x, clientY: y}]}) as unknown as TouchEvent;
  const render = () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    return {onLongPress, handlers: renderHook(() => useLongPress(onLongPress)).result.current};
  };

  it('fires once after half a second, even if the finger trembles', () => {
    const {onLongPress, handlers} = render();
    handlers.onTouchStart(touch(0));
    handlers.onTouchMove(touch(6, 6));
    vi.advanceTimersByTime(499);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
  it('is no long press when the finger moves away or is lifted', () => {
    const {onLongPress, handlers} = render();
    handlers.onTouchStart(touch(0));
    handlers.onTouchMove(touch(11));
    handlers.onTouchStart(touch(0));
    handlers.onTouchEnd();
    handlers.onTouchMove(touch(0));
    handlers.onTouchStart({touches: []} as unknown as TouchEvent);
    vi.advanceTimersByTime(1000);
    expect(onLongPress).not.toHaveBeenCalled();
  });
});

describe('entries', () => {
  const [file] = toFileEntries([{id: 'f', original_name: 'a.txt', uploaded_at: '2026-01-01', size_bytes: 5} as never]);
  const [folder] = toFolderEntries([{id: 'd', name: 'docs', created_at: null} as never]);

  it('have a name, a date and a kind', () => {
    expect([file, folder].map(getEntryName)).toEqual(['a.txt', 'docs']);
    expect([file, folder].map(getEntryDateIso)).toEqual(['2026-01-01', null]);
  });
  it('keep their key when the server gives them a new id', () => {
    expect(entryKey({...file, id: 'other'})).toBe(entryKey(file));
    expect(entryKey(folder)).toBe('folder|d|');
  });
});
