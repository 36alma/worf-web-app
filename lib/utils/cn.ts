import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The font sizes that `tailwind.config.ts` adds. Without this list tailwind-merge takes `text-caption` for a colour, and
 * drops it as soon as a colour like `text-fg-muted` comes after it.
 */
const twMerge = extendTailwindMerge({ extend: { theme: { text: ['title', 'section', 'body', 'caption'] } } });

/**
 * Merge Tailwind class names, resolving conflicts (last wins).
 * Single source of truth for the `cn` helper across the app.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
