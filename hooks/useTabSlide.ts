'use client';

import {useEffect, useRef} from 'react';
import {prefersReducedMotion} from '@/lib/motion/reducedMotion';

const SLIDE_MS = 260;

/**
 * For a list of tabs in which the selected one is marked by its `::before`: when another tab is selected, the mark
 * slides over from the one before. The mark itself is plain CSS, so it is in its place without this too.
 */
export function useTabSlide<T extends HTMLElement>(disabled = false) {
  const listRef = useRef<T>(null);

  useEffect(() => {
    if (disabled || !listRef.current) return;
    const observer = new MutationObserver((changes) => {
      if (prefersReducedMotion()) return;
      const tabs = changes.map(({target}) => target as HTMLElement);
      const from = tabs.find((tab) => tab.getAttribute('aria-selected') !== 'true')?.getBoundingClientRect();
      const selected = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
      const to = selected?.getBoundingClientRect();
      if (!from?.width || !to?.width) return;

      const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
      selected?.animate?.([{transform: start}, {transform: 'none'}], {
        duration: SLIDE_MS,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        pseudoElement: '::before'
      });
    });
    observer.observe(listRef.current, {subtree: true, attributeFilter: ['aria-selected']});
    return () => observer.disconnect();
  }, [disabled]);

  return listRef;
}
