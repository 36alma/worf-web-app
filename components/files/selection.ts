/** Selection + keyboard-shortcut rules of the files view, kept free of React so they can be tested. */

/** Ids from `anchorId` to `targetId` (inclusive) in display order; just the target when there is no usable anchor. */
export function rangeIds(orderedIds: string[], anchorId: string | null, targetId: string): string[] {
  const to = orderedIds.indexOf(targetId);
  if (to === -1) return [];
  const from = anchorId === null ? -1 : orderedIds.indexOf(anchorId);
  if (from === -1) return [targetId];
  const [low, high] = from <= to ? [from, to] : [to, from];
  return orderedIds.slice(low, high + 1);
}

/**
 * Selection after a click on an entry:
 * Shift = range from the anchor (replaces the selection; Ctrl/Cmd+Shift adds it), Ctrl/Cmd = toggle one.
 */
export function selectionAfterClick(args: {
  current: Set<string>;
  orderedIds: string[];
  anchorId: string | null;
  targetId: string;
  shift: boolean;
  toggle: boolean;
}): Set<string> {
  const {current, orderedIds, anchorId, targetId, shift, toggle} = args;
  if (shift) {
    const range = rangeIds(orderedIds, anchorId, targetId);
    return new Set(toggle ? [...current, ...range] : range);
  }
  const next = new Set(current);
  if (next.has(targetId)) next.delete(targetId);
  else next.add(targetId);
  return next;
}

export type ShortcutAction = 'selectAll' | 'clear' | 'delete' | 'rename' | 'open';

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export type ShortcutTarget = 'typing' | 'interactive' | 'other';

export interface ShortcutState {
  target: ShortcutTarget;
  /** A dialog, alert dialog or menu is open — they own the keyboard. */
  overlayOpen: boolean;
  entryCount: number;
  selectedCount: number;
}

/**
 * Which files-view action a key press means, or `null` to leave it to the browser.
 * Typing targets (inputs, the editor) and open overlays are never hijacked; Enter on a focused
 * button/link keeps its native meaning.
 */
export function resolveShortcut(event: ShortcutKeyEvent, state: ShortcutState): ShortcutAction | null {
  if (state.target === 'typing' || state.overlayOpen || event.altKey) return null;
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (mod) {
    if (key === 'a' && !event.shiftKey && state.entryCount > 0) return 'selectAll';
    return null;
  }
  if (event.shiftKey) return null;

  if (key === 'escape') return state.selectedCount > 0 ? 'clear' : null;
  if (key === 'delete') return state.selectedCount > 0 ? 'delete' : null;
  if (key === 'f2') return state.selectedCount === 1 ? 'rename' : null;
  if (key === 'enter') return state.selectedCount === 1 && state.target === 'other' ? 'open' : null;
  return null;
}

export function classifyTarget(target: EventTarget | null): ShortcutTarget {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return 'other';
  if (
    el.isContentEditable ||
    el.closest('textarea,select,[contenteditable="true"],[contenteditable=""],[role="textbox"],[role="combobox"],[role="searchbox"],.ProseMirror')
  ) {
    return 'typing';
  }
  const input = el.closest('input') as HTMLInputElement | null;
  if (input && !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(input.type)) return 'typing';
  if (el.closest('button,a,summary,input,[role="button"],[role="menuitem"],[role="option"],[role="tab"],[data-entry-id]')) {
    return 'interactive';
  }
  return 'other';
}
