import {NAVIGATION_START} from '@/lib/navigation/progress';

/** Called by Next when a navigation begins, whether from a link, from code or from the back button. */
export function onRouterTransitionStart(url: string) {
  window.dispatchEvent(new CustomEvent(NAVIGATION_START, {detail: url}));
}
