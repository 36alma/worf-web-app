// @vitest-environment jsdom
import {act, cleanup, renderHook} from '@testing-library/react';
import {afterEach, expect, it} from 'vitest';
import {useViewMode} from '../useViewMode';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('starts as a list and remembers the chosen view for the next visit', () => {
  const first = renderHook(() => useViewMode());
  expect(first.result.current[0]).toBe('list');
  act(() => first.result.current[1]('grid'));
  expect(first.result.current[0]).toBe('grid');
  first.unmount();

  const second = renderHook(() => useViewMode());
  expect(second.result.current[0]).toBe('grid');
  act(() => second.result.current[1]('list'));
  second.unmount();

  expect(renderHook(() => useViewMode()).result.current[0]).toBe('list');
});

it('shows the list when something else is stored', () => {
  localStorage.setItem('worf-files-view', 'tiles');
  expect(renderHook(() => useViewMode()).result.current[0]).toBe('list');
});
