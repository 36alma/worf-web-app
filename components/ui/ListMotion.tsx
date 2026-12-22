'use client';

import {Component, createElement, createRef, type HTMLAttributes, type ReactNode} from 'react';
import {diffIds, planListMotion, type Point} from '@/lib/motion/planListMotion';
import {prefersReducedMotion} from '@/lib/motion/reducedMotion';
import {cn} from '@/lib/utils/cn';

/** With more new items than this most of the list would light up, which points at nothing. */
const MAX_HIGHLIGHTED = 3;
const HIGHLIGHT_MS = 1600;
const FADE_IN_MS = 180;
const FADE_OUT_MS = 140;
const MOVE_MS = 260;
/** The others close up only once the removed item has started to fade, so the two do not overlap. */
const MOVE_DELAY_MS = 60;
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** Inherited by the items from the list around them, which their fading copies are outside of. */
const INHERITED = ['color', 'font', 'letterSpacing', 'lineHeight', 'textAlign', 'whiteSpace'] as const;

export interface ListMotionProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'ul' | 'ol';
  /** The items' keys in the order shown; each item's element carries its own in `data-motion-id`. See `stableKeys`. */
  ids: readonly string[];
  /** What decides which items are listed (filters, search, page). Items that turn up because it changed are not new. */
  scope?: string;
  /** Shown in place of the list while it has no items. */
  whenEmpty?: ReactNode;
  /** Scrolls to a new item that is off the screen. For lists that only grow when the user adds something. */
  reveal?: boolean;
}

interface Snapshot {
  positions: Map<string, Point>;
  /** Copies of the removed items, and the element to put them in. */
  ghosts: HTMLElement[];
  host: Element;
}

const sameIds = (a: readonly string[], b: readonly string[]) => a === b || (a.length === b.length && a.every((id, index) => id === b[index]));

const isOnScreen = ({top, bottom, width, height}: DOMRect) => bottom > 0 && top < window.innerHeight && width > 0 && height > 0;

/**
 * A list that shows what happened to it: a new item slides in and stays highlighted for a moment, a removed one fades
 * out, the rest glide to their new places. A class, because only `getSnapshotBeforeUpdate` can still see the DOM before
 * React changes it.
 *
 * Mount it when the first load is over, or everything loaded counts as new. Then keep it mounted, also when the list is
 * empty (see `whenEmpty`), or the last item disappears at once. `aria-busy` dims it while its next state is loading.
 */
export default class ListMotion extends Component<ListMotionProps, object, Snapshot | null> {
  private container = createRef<HTMLElement>();
  private running = new Set<Animation>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private layer: HTMLElement | null = null;
  /** The scope the listed items belong to. It changes later than the prop when the items are loaded from the server. */
  private listedScope = this.props.scope;

  getSnapshotBeforeUpdate(previous: ListMotionProps): Snapshot | null {
    if (sameIds(previous.ids, this.props.ids) || prefersReducedMotion()) return null;
    const items = this.items(previous.ids);
    const removed = this.props.scope === this.listedScope ? diffIds(previous.ids, this.props.ids).removed : [];
    return {
      positions: this.positions(items),
      ghosts: removed.flatMap((id) => copyInPlace(items.get(id)) ?? []),
      host: layerOf(this.container.current)
    };
  }

  componentDidUpdate(previous: ListMotionProps, _state: object, before: Snapshot | null) {
    if (sameIds(previous.ids, this.props.ids)) return;
    const sameScope = this.props.scope === this.listedScope;
    this.listedScope = this.props.scope;
    if (this.props.reveal && sameScope) this.reveal(diffIds(previous.ids, this.props.ids).added);
    if (!before) return;

    this.stop();
    const items = this.items(this.props.ids);
    const plan = planListMotion(before.positions, this.positions(items));
    if (plan.kind === 'appear' || plan.kind === 'replace') {
      // The elements right around the items rather than the whole list: the heading of a table stays still.
      const parents = new Set([...items.values()].map((item) => item.parentElement!));
      for (const parent of parents) this.animate(parent, [{opacity: 0}, {opacity: 1}], {duration: FADE_IN_MS, easing: 'ease-out'});
      if (plan.kind === 'replace' || !sameScope) return;
    }

    const delay = before.ghosts.length > 0 ? MOVE_DELAY_MS : 0;
    if (sameScope) {
      this.fadeOut(before);
      for (const {id, dx, dy} of plan.moved) {
        const item = items.get(id)!;
        const {top, bottom} = item.getBoundingClientRect();
        // Moves that begin and end outside the screen cannot be seen.
        if (Math.min(top, top + dy) > window.innerHeight || Math.max(bottom, bottom + dy) < 0) continue;
        this.animate(item, [{transform: `translate(${dx}px, ${dy}px)`}, {transform: 'none'}], {
          duration: MOVE_MS,
          delay,
          fill: 'backwards',
          easing: EASE_OUT
        });
      }
      if (plan.added.length <= MAX_HIGHLIGHTED) this.highlight(plan.added.map((id) => items.get(id)!));
    }
    if (plan.kind === 'appear') return;
    for (const id of plan.entered) {
      const from = sameScope ? {opacity: 0, transform: 'translateY(-8px)'} : {opacity: 0};
      this.animate(items.get(id)!, [from, {}], {duration: FADE_IN_MS, delay, fill: 'backwards', easing: EASE_OUT});
    }
  }

  componentWillUnmount() {
    this.stop();
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  private items(ids: readonly string[]): Map<string, HTMLElement> {
    const listed = new Set(ids);
    const elements = this.container.current?.querySelectorAll<HTMLElement>('[data-motion-id]') ?? [];
    return new Map([...elements].map((element) => [element.dataset.motionId!, element] as const).filter(([id]) => listed.has(id)));
  }

  /** Measured from the list's own corner, so that scrolling or a banner opening above it does not count as moving. */
  private positions(items: ReadonlyMap<string, HTMLElement>): Map<string, Point> {
    const origin = this.container.current?.getBoundingClientRect() ?? {left: 0, top: 0};
    return new Map([...items].map(([id, item]) => {
      const {left, top} = item.getBoundingClientRect();
      return [id, {x: left - origin.left, y: top - origin.top}];
    }));
  }

  private animate(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions, onEnd?: () => void) {
    const animation = element.animate?.(keyframes, options);
    if (!animation) {
      onEnd?.();
      return;
    }
    this.running.add(animation);
    animation.onfinish = () => {
      this.running.delete(animation);
      onEnd?.();
    };
  }

  /** Ends everything still moving, so that the next measurement sees the items in their real places. */
  private stop() {
    this.running.forEach((animation) => animation.cancel());
    this.running.clear();
    this.layer?.remove();
    this.layer = null;
  }

  private fadeOut({ghosts, host}: Snapshot) {
    if (ghosts.length === 0) return;
    const layer = document.createElement('div');
    layer.className = 'motion-ghosts';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(...ghosts);
    host.append(layer);
    // The layer starts at the corner of the screen, unless the host is placed with a transform, as popups are.
    const {left, top} = layer.getBoundingClientRect();
    for (const ghost of ghosts) ghost.style.transform = `translate(${-left}px, ${-top}px)`;
    this.layer = layer;
    this.animate(layer, [{opacity: 1}, {opacity: 0}], {duration: FADE_OUT_MS, easing: 'ease-in', fill: 'forwards'}, () => layer.remove());
  }

  private highlight(items: HTMLElement[]) {
    if (items.length === 0) return;
    items.forEach((item) => item.setAttribute('data-motion-new', ''));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      items.forEach((item) => item.removeAttribute('data-motion-new'));
    }, HIGHLIGHT_MS);
    this.timers.add(timer);
  }

  private reveal(added: readonly string[]) {
    const [first] = added.length <= MAX_HIGHLIGHTED ? this.items(added).values() : [];
    first?.scrollIntoView({block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth'});
  }

  render() {
    const {as = 'div', ids, scope: _scope, whenEmpty, reveal: _reveal, className, ...rest} = this.props;
    if (ids.length === 0 && whenEmpty) return whenEmpty;
    return createElement(as, {...rest, ref: this.container, className: cn('motion-list', className)});
  }
}

/** The window, panel or popup that the list is in, or else the page: a copy put on the page would be behind those. */
function layerOf(list: Element | null): Element {
  for (let element = list; element; element = element.parentElement) {
    if (getComputedStyle(element).position === 'fixed') return element;
  }
  return document.body;
}

/** A lifeless copy of an item, fixed where the item is on the screen now; `null` when it cannot be seen. */
function copyInPlace(item: HTMLElement | undefined): HTMLElement | null {
  const rect = item?.getBoundingClientRect();
  if (!item || !rect || !isOnScreen(rect)) return null;

  const copy = item.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('[id], [name]')]) {
    element.removeAttribute('id');
    element.removeAttribute('name');
  }
  copy.removeAttribute('data-motion-id');

  let ghost = copy;
  if (item instanceof HTMLTableRowElement) {
    // A row on its own loses its columns: it needs a table around it and the widths the cells had.
    [...item.cells].forEach((cell, index) => {
      const {width} = cell.getBoundingClientRect();
      Object.assign((copy as HTMLTableRowElement).cells[index].style, {width: `${width}px`, minWidth: `${width}px`, maxWidth: `${width}px`});
    });
    ghost = document.createElement('table');
    ghost.append(document.createElement('tbody'));
    ghost.firstElementChild!.append(copy);
  }

  const inherited = getComputedStyle(item);
  for (const property of INHERITED) ghost.style[property] = inherited[property];
  Object.assign(ghost.style, {
    position: 'absolute',
    boxSizing: 'border-box',
    margin: '0',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`
  });
  return ghost;
}
