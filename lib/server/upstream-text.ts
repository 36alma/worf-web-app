/**
 * An upstream error body without the session token. Validation errors (422) echo the received input,
 * and the proxy puts the token into the request body.
 */
export const redactToken = (text: string, token: string | undefined): string =>
  token ? text.replaceAll(token, '[redacted]') : text;

/** An upstream error body for the logs: also without the echoed `input`, which can hold passwords and content. */
export const describeForLog = (text: string): string => {
  try {
    return JSON.stringify(JSON.parse(text), (key, value) => (key === 'input' ? undefined : value));
  } catch {
    return `[non-JSON body, ${text.length} characters]`;
  }
};

/** Upstream answers are served from the app's own origin, so none of them may be rendered as a document. */
export const safeTextContentType = (contentType: string): string =>
  /^\s*(application\/json|text\/plain|text\/calendar|text\/csv)\s*(;|$)/i.test(contentType)
    ? contentType
    : 'text/plain; charset=utf-8';
