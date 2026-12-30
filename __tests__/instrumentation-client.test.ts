// @vitest-environment jsdom
import {expect, it, vi} from 'vitest';
import {NAVIGATION_START} from '@/lib/navigation/progress';
import {onRouterTransitionStart} from '../instrumentation-client';

it('announces a navigation with its address', () => {
  const heard = vi.fn();
  window.addEventListener(NAVIGATION_START, heard, {once: true});
  onRouterTransitionStart('/hu/files');
  expect(heard).toHaveBeenCalledTimes(1);
  expect((heard.mock.calls[0][0] as CustomEvent).detail).toBe('/hu/files');
});
