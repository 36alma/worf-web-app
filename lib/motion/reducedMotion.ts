/** The CSS rule for reduced motion does not reach animations started from code, so those have to ask first. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
