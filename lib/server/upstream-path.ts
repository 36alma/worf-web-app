/**
 * Whether a proxied path could climb out of `/v1/`. Checked fully decoded: the URL parser leaves `%2e%2e%2f` alone,
 * but a server in front of the API may decode it and resolve the `..`.
 */
export const hasDotSegments = (path: string): boolean => {
  let decoded = path;
  try {
    for (let next = decodeURIComponent(decoded); next !== decoded; next = decodeURIComponent(decoded)) decoded = next;
  } catch {
    return true; // malformed encoding: what the upstream would make of it is unknown
  }
  return decoded.split(/[/\\]/).some((segment) => /^\.{1,2}$/.test(segment.replace(/[\t\n\r]/g, '')));
};
