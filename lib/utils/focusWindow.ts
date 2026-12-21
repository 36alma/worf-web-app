/**
 * For `onOpenAutoFocus`: the window itself gets the focus. Radix would pick its first button, the closing X, which then
 * shows a ring from the first key press on, and Enter would close the window that has just been opened.
 */
export function focusWindow(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus({preventScroll: true});
}
