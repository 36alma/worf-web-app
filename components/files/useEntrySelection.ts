'use client';

import {useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent} from 'react';
import {useTouchInput} from '@/hooks/useTouchInput';
import {stableKeys} from '@/lib/utils/stableKeys';
import {entryKey, getEntryName, type FsEntry} from './entryTypes';
import {selectionAfterClick} from './selection';

/** How long an entry has to be held to be selected. */
const HOLD_MS = 500;
/** How far a finger may slip meanwhile. */
const FINGER_SLIP_PX = 10;
/** The mouse drags the entry from here on, so it no longer holds it. */
export const MOUSE_DRAG_PX = 5;

const elementOf = (target: EventTarget) => (target as Element).closest<HTMLElement>('[data-entry-id]');
/** The star or the menu of an entry, say, but not what opens it: that is marked with `data-entry-open`. */
const isOwnControl = (target: EventTarget) => (target as Element).closest('button:not([data-entry-open]), a, input') !== null;

/**
 * The selection of the files view, as phones have it: holding an entry selects it, and while anything is selected a
 * click selects or unselects too, instead of opening. Ctrl/Cmd+click and Shift+click select at any time.
 *
 * The entries are recognised by `data-entry-id` inside the element that gets the `handlers`. What is selected is
 * remembered by key: the ids are different in every response.
 */
export function useEntrySelection(entries: readonly FsEntry[], listedEntries: readonly FsEntry[]) {
  const isTouch = useTouchInput();
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  /** Where Shift+click ranges start: the entry last selected without Shift. */
  const anchor = useRef<string | null>(null);
  const press = useRef<{element: HTMLElement; end: () => void} | null>(null);
  const clickEndsHold = useRef(false);

  const keysById = useMemo(() => {
    const keys = stableKeys(entries, (entry) => `${entryKey(entry)}|${getEntryName(entry)}`);
    return new Map(entries.map((entry, index) => [entry.id, keys[index]]));
  }, [entries]);
  const keysOf = (items: readonly FsEntry[]) => items.flatMap(({id}) => keysById.get(id) ?? []);

  const selectedEntries = useMemo(() => entries.filter(({id}) => selectedKeys.has(keysById.get(id)!)), [entries, keysById, selectedKeys]);
  const selectedIds = useMemo(() => new Set(selectedEntries.map(({id}) => id)), [selectedEntries]);

  // A hold can last longer than the ids: it needs those of its end.
  const latestKeysById = useRef(keysById);
  useEffect(() => {
    latestKeysById.current = keysById;
  }, [keysById]);
  useEffect(() => () => press.current?.end(), []);

  const selectHeld = () => {
    if (!press.current) return;
    const {element, end} = press.current;
    end();
    clickEndsHold.current = true;
    const key = latestKeysById.current.get(element.dataset.entryId!);
    if (key === undefined) return;
    anchor.current = key;
    setSelectedKeys((current) => new Set(current).add(key));
  };

  const click = (targetId: string, {shift = false, toggle = false} = {}) => {
    const anchorId = anchor.current;
    setSelectedKeys((current) => selectionAfterClick({current, orderedIds: keysOf(listedEntries), anchorId, targetId, shift, toggle}));
    if (!shift) anchor.current = targetId;
  };

  const handlePointerDown = (event: PointerEvent) => {
    press.current?.end();
    clickEndsHold.current = false;
    const element = elementOf(event.target);
    if (!element || isOwnControl(event.target)) return;
    if (!event.isPrimary || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) return;

    const {clientX, clientY, pointerType} = event;
    const slip = pointerType === 'mouse' ? MOUSE_DRAG_PX : FINGER_SLIP_PX;
    const listeners = new AbortController();
    const timer = setTimeout(selectHeld, HOLD_MS);
    const end = () => {
      clearTimeout(timer);
      listeners.abort();
      press.current = null;
    };
    press.current = {element, end};
    const {signal} = listeners;
    window.addEventListener('pointermove', (move) => Math.hypot(move.clientX - clientX, move.clientY - clientY) > slip && end(), {signal});
    window.addEventListener('pointerup', end, {signal});
    // Scrolling the page takes the finger over.
    window.addEventListener('pointercancel', end, {signal});
  };

  const handleClick = (event: MouseEvent) => {
    // Only the keyboard clicks without a `detail`, and that is never the end of a hold.
    const endsHold = clickEndsHold.current && event.detail > 0;
    clickEndsHold.current = false;
    const key = keysById.get(elementOf(event.target)?.dataset.entryId ?? '');
    const shift = event.shiftKey;
    const toggle = event.ctrlKey || event.metaKey;
    const selects = shift || toggle || (selectedEntries.length > 0 && !isOwnControl(event.target));
    if (!endsHold && (key === undefined || !selects)) return;

    event.preventDefault();
    event.stopPropagation();
    if (endsHold || key === undefined) return;
    window.getSelection()?.removeAllRanges();
    click(key, {shift, toggle});
  };

  const handleContextMenu = (event: MouseEvent) => {
    if (!isTouch || !elementOf(event.target)) return;
    // The browser has noticed the long press itself. Its menu for pictures and texts would only be in the way.
    event.preventDefault();
    selectHeld();
  };

  return {
    selectedEntries,
    /** The ids that the selected entries have now. */
    selectedIds,
    toggle: (entry: FsEntry) => keysOf([entry]).forEach((key) => click(key)),
    /** Selects what is listed, and nothing else. */
    selectAll: () => setSelectedKeys(new Set(keysOf(listedEntries))),
    clear: () => setSelectedKeys(new Set()),
    handlers: {onPointerDownCapture: handlePointerDown, onClickCapture: handleClick, onContextMenuCapture: handleContextMenu}
  };
}
