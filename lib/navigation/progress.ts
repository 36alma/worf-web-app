/** Fired on `window` when the router starts loading another address, which is the event's `detail`. */
export const NAVIGATION_START = 'app:navigation-start';

/** Whether opening `url` replaces the page shown at `pathname`; a changed query or hash alone does not. */
export function leavesPage(url: string, pathname: string, origin: string): boolean {
  return new URL(url, origin).pathname !== pathname;
}
