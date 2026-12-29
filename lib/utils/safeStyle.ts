/**
 * The styles that rich text may carry: what the editor writes, and colors. Anything else, `position` above all,
 * would let a post cover the interface. The value has no `/`, `:` or quotes, so it cannot load a `url()`.
 */
const declaration = String.raw`\s*(?:text-align|(?:min-)?width|(?:background-)?color)\s*:[\w\s.%#(),-]+`;
const SAFE_DECLARATION = new RegExp(`^${declaration}$`, 'i');

/** Matches a whole `style` value that has safe declarations only. */
export const SAFE_STYLE = new RegExp(`^${declaration}(?:;${declaration})*(?:;\\s*)?$`, 'i');

/** The safe declarations of a `style` value. */
export const filterStyle = (style: string): string =>
  style
    .split(';')
    .filter((part) => SAFE_DECLARATION.test(part))
    .map((part) => part.trim())
    .join('; ');
