// @vitest-environment jsdom
import {cleanup, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {useUiStore} from '@/lib/store/uiStore';
import {usePageTitle} from '../usePageTitle';
import {usePageTransition} from '../usePageTransition';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('usePageTitle gives the title for as long as the page is open', () => {
  const {rerender, unmount} = renderHook((title: string) => usePageTitle(title), {initialProps: 'One'});
  expect(useUiStore.getState().pageTitle).toBe('One');
  rerender('Two');
  expect(useUiStore.getState().pageTitle).toBe('Two');
  unmount();
  expect(useUiStore.getState().pageTitle).toBe('');
});

describe('usePageTransition', () => {
  const render = () => {
    const animate = vi.fn();
    const ref = {current: {animate} as unknown as HTMLElement};
    const {rerender} = renderHook((path: string) => usePageTransition(ref, path), {initialProps: '/a'});
    return {animate, rerender};
  };
  it('fades in only when the address changes', () => {
    const {animate, rerender} = render();
    rerender('/a');
    expect(animate).not.toHaveBeenCalled();
    rerender('/b');
    expect(animate).toHaveBeenCalledTimes(1);
  });
  it('does not move for those who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({matches: true}));
    const {animate, rerender} = render();
    rerender('/b');
    expect(animate).not.toHaveBeenCalled();
  });
});
