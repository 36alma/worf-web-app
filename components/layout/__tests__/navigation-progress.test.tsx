// @vitest-environment jsdom
import {cleanup, render} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {onRouterTransitionStart} from '@/instrumentation-client';

const route = vi.hoisted(() => ({pathname: '/hu/files'}));
vi.mock('next/navigation', () => ({usePathname: () => route.pathname}));

import NavigationProgress from '../NavigationProgress';

describe('NavigationProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    route.pathname = '/hu/files';
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const setup = () => {
    const {container, rerender} = render(<NavigationProgress />);
    return {
      isActive: () => (container.firstChild as HTMLElement).dataset.active === 'true',
      arrive: (pathname: string) => {
        route.pathname = pathname;
        rerender(<NavigationProgress />);
      }
    };
  };

  it('runs from the start of a navigation until the new page is shown', () => {
    const {isActive, arrive} = setup();
    expect(isActive()).toBe(false);
    onRouterTransitionStart('/hu/posts');
    expect(isActive()).toBe(true);
    arrive('/hu/posts');
    expect(isActive()).toBe(false);
  });

  it('stays off when only the query or the hash changes', () => {
    const {isActive} = setup();
    onRouterTransitionStart('/hu/files?view=grid');
    onRouterTransitionStart(`${window.location.origin}/hu/files#top`);
    expect(isActive()).toBe(false);
  });

  it('gives up on a page that never arrives', () => {
    const {isActive} = setup();
    onRouterTransitionStart('/hu/posts');
    vi.advanceTimersByTime(8000);
    expect(isActive()).toBe(false);
  });
});
