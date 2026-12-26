'use client';

import {useEffect, useRef} from 'react';
import {usePathname} from 'next/navigation';
import {NAVIGATION_START, leavesPage} from '@/lib/navigation/progress';

/** A navigation that never arrives (a failed or cancelled load) must not leave the bar running. */
const GIVE_UP_MS = 8000;

/** Thin bar on top of the screen while the next page loads; quick page changes finish before it would show. */
export default function NavigationProgress() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    let giveUp: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      clearTimeout(giveUp);
      delete bar.dataset.active;
    };
    // Written straight to the element: the router fires this inside a React transition, and a state update made there
    // would only show once the new page is ready.
    const start = (event: Event) => {
      if (!leavesPage((event as CustomEvent<string>).detail, pathname, window.location.origin)) return;
      clearTimeout(giveUp);
      giveUp = setTimeout(stop, GIVE_UP_MS);
      bar.dataset.active = 'true';
    };

    window.addEventListener(NAVIGATION_START, start);
    // Runs when the address changes, which is when the new page is on screen.
    return () => {
      window.removeEventListener(NAVIGATION_START, start);
      stop();
    };
  }, [pathname]);

  return <div ref={barRef} className="navigation-progress" aria-hidden />;
}
