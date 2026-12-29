import {defaultLocale, locales, type Locale} from '@/i18n/config';

/** The locale if the app has it, else the default one. Anything else must not get into a redirect path. */
export const safeLocale = (locale: string | null | undefined): Locale =>
  locales.find((known) => known === locale) ?? defaultLocale;

/**
 * The URL of an in-app path, or null if it leads off the origin. The resolved URL is what gets checked: the URL
 * parser reads `/\host` and `/<tab>/host` as `//host`, so a look at the first characters is not enough.
 */
export const resolveSameOrigin = (path: string | null, origin: string): URL | null => {
  if (!path?.startsWith('/')) return null;
  try {
    const url = new URL(path, origin);
    return url.origin === new URL(origin).origin ? url : null;
  } catch {
    return null;
  }
};
