import DOMPurify from 'dompurify';
import {filterStyle} from './safeStyle';

// There is no DOM on the server, and no hooks there either.
if (typeof window !== 'undefined') {
  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName !== 'style') return;
    data.attrValue = filterStyle(data.attrValue);
    if (!data.attrValue) data.keepAttr = false;
  });
  // A named target would hand `window.opener` to the opened page.
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!node.hasAttribute('target')) return;
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  });
}

/**
 * User-written rich text, made safe for `dangerouslySetInnerHTML`. `data-*` attributes stay: mentions and command
 * chips rely on them. On the server nothing is rendered.
 */
export const sanitizeHtml = (html: string): string =>
  typeof window === 'undefined'
    ? ''
    : DOMPurify.sanitize(html, {
        USE_PROFILES: {html: true},
        FORBID_TAGS: ['style', 'form'],
        ADD_ATTR: ['target']
      });
