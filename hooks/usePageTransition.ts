'use client';

import {useLayoutEffect, useRef, type RefObject} from 'react';
import {prefersReducedMotion} from '@/lib/motion/reducedMotion';

/**
 * Fades the page in when the address changes. The element itself outlives the pages, so a CSS animation on it would run
 * only once. Opacity only: a transform would move the fixed bars inside the page while it runs.
 */
export function usePageTransition(ref: RefObject<HTMLElement>, pathname: string) {
  const shown = useRef(pathname);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (prefersReducedMotion()) return;
    ref.current?.animate?.([{opacity: 0}, {opacity: 1}], {duration: 180, easing: 'ease-out'});
  }, [ref, pathname]);
}
