/**
 * There is no backend "my-capabilities" endpoint for files/folders (see
 * spec §1.4/§9.3): action buttons are shown optimistically and, on a 403
 * response, the specific (scope, action, id) combination is remembered for
 * the rest of the browser session so the UI stops offering — and the user
 * stops re-triggering — an action the backend has already refused.
 */
type EntryScope = 'file' | 'folder';

const forbiddenActions = new Set<string>();

const key = (scope: EntryScope, action: string, id: string) => `${scope}:${action}:${id}`;

export function markForbidden(scope: EntryScope, action: string, id: string): void {
  forbiddenActions.add(key(scope, action, id));
}

export function isForbidden(scope: EntryScope, action: string, id: string): boolean {
  return forbiddenActions.has(key(scope, action, id));
}

export function resetForbiddenCache(): void {
  forbiddenActions.clear();
}

/** The flags a file share has. */
export const FILE_SHARE_FLAGS = ['can_view', 'can_download', 'can_edit', 'can_delete', 'can_share'] as const;

/** The flags a folder share has: also whether files can be put into it. */
export const FOLDER_SHARE_FLAGS = ['can_view', 'can_download', 'can_upload', 'can_edit', 'can_delete', 'can_share'] as const;

export type ShareFlagKey = (typeof FOLDER_SHARE_FLAGS)[number];

/**
 * The wanted flags, without those above `grantable`. Every one of `keys` is spelled out: the backend takes a missing
 * `can_view` or `can_download` for `true`, so leaving one out would grant it. The backend does not enforce what it lists
 * as grantable, so nothing above that may be sent.
 */
export function limitShareFlags<K extends ShareFlagKey>(
  keys: readonly K[],
  wanted: Partial<Record<ShareFlagKey, boolean>>,
  grantable: Record<K, boolean>
): Record<K, boolean> {
  return Object.fromEntries(keys.map((flag) => [flag, wanted[flag] === true && grantable[flag]])) as Record<K, boolean>;
}
