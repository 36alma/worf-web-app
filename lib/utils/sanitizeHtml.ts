import DOMPurify from 'dompurify';

/**
 * User-written rich text, made safe for `dangerouslySetInnerHTML`. `data-*` attributes stay: mentions and command
 * chips rely on them. There is no DOM on the server, so nothing is rendered there.
 */
export const sanitizeHtml = (html: string): string =>
  typeof window === 'undefined'
    ? ''
    : DOMPurify.sanitize(html, {
        USE_PROFILES: {html: true},
        FORBID_TAGS: ['style', 'form'],
        ADD_ATTR: ['target']
      });
