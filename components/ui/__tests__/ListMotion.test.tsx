// @vitest-environment jsdom
import {act, cleanup, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import ListMotion from '../ListMotion';

const ROW = 40;
const animate = vi.fn();
/** What each started animation was asked to do, and to which element. */
const animated = () => animate.mock.calls.map(([element, keyframes]) => ({element: element as HTMLElement, keyframes}));
const finishAnimations = () => act(() => animate.mock.results.forEach(({value}) => value.onfinish?.()));

const reduceMotion = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({matches}) as never;
};

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
  animate.mockReset().mockImplementation(() => ({cancel: vi.fn(), onfinish: null}));
  Element.prototype.animate = function (this: Element, keyframes: unknown, options: unknown) {
    return animate(this, keyframes, options);
  } as never;
  // jsdom has no layout: the rows are 40px high and stand below each other in document order.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const index = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    const top = this.hasAttribute('data-motion-id') ? index * ROW : 0;
    return {left: 0, top, right: 200, bottom: top + ROW, width: 200, height: ROW, x: 0, y: top} as DOMRect;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const list = (ids: string[], scope?: string, reveal?: boolean) => (
  <ListMotion as="ul" ids={ids} scope={scope} reveal={reveal} whenEmpty={<p>nothing here</p>}>
    {ids.map((id) => (
      <li key={id} data-motion-id={id}>
        {id}
      </li>
    ))}
  </ListMotion>
);
const highlighted = () => [...document.querySelectorAll('[data-motion-new]')].map((element) => element.textContent);

describe('ListMotion', () => {
  it('highlights an item that has just been added, then lets it go', () => {
    const {rerender} = render(list(['a', 'b']));
    expect(highlighted()).toEqual([]);
    rerender(list(['new', 'a', 'b']));
    expect(highlighted()).toEqual(['new']);
    act(() => void vi.advanceTimersByTime(1600));
    expect(highlighted()).toEqual([]);
  });

  it('does not take the results of another filter for new items, however late they arrive', () => {
    const {rerender} = render(list(['a', 'b'], 'all'));
    rerender(list(['a', 'b'], 'images'));
    rerender(list(['a', 'c'], 'images'));
    expect(highlighted()).toEqual([]);
    rerender(list(['a', 'c', 'new'], 'images'));
    expect(highlighted()).toEqual(['new']);
  });

  it('leaves the rest of the list still when a filter changes', () => {
    const {rerender} = render(list(['a', 'b', 'c'], ''));
    rerender(list(['c'], 'search'));
    expect(animate).not.toHaveBeenCalled();
    expect(document.querySelector('.motion-ghosts')).toBeNull();
  });

  it('does not highlight when more than three items are new', () => {
    const {rerender} = render(list(['a']));
    rerender(list(['a', 'b', 'c', 'd', 'e']));
    expect(highlighted()).toEqual([]);
  });

  it('fades a removed item where it was and slides the others to their place', () => {
    const {rerender} = render(list(['a', 'b']));
    rerender(list(['b']));
    const ghost = document.querySelector('.motion-ghosts')!;
    expect(ghost.textContent).toBe('a');
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    const row = screen.getByText('b');
    expect(animated().find(({element}) => element === row)?.keyframes).toEqual([
      {transform: `translate(0px, ${ROW}px)`},
      {transform: 'none'}
    ]);
    finishAnimations();
    expect(document.querySelector('.motion-ghosts')).toBeNull();
  });

  it('does not highlight the older item that a deletion pulls into a paged list', () => {
    const {rerender} = render(list(['a', 'b', 'c']));
    rerender(list(['a', 'c', 'older']));
    expect(document.querySelector('.motion-ghosts')?.textContent).toBe('b');
    expect(highlighted()).toEqual([]);
  });

  it('shows the empty message in place of the list, with the last item still fading out', () => {
    const {rerender} = render(list(['a']));
    expect(screen.queryByText('nothing here')).toBeNull();
    rerender(list([]));
    expect(screen.getByText('nothing here')).toBeTruthy();
    expect(document.querySelector('ul')).toBeNull();
    expect(document.querySelector('.motion-ghosts')?.textContent).toBe('a');
  });

  it('highlights the first item of a list that was empty', () => {
    const {rerender} = render(list([]));
    rerender(list(['first']));
    expect(highlighted()).toEqual(['first']);
  });

  it('puts the fading copy into the window the list is in, not behind it', () => {
    const inDialog = (ids: string[]) => (
      <div role="dialog" style={{position: 'fixed'}}>
        {list(ids)}
      </div>
    );
    const {rerender} = render(inDialog(['a', 'b']));
    rerender(inDialog(['b']));
    expect(screen.getByRole('dialog').querySelector('.motion-ghosts')?.textContent).toBe('a');
  });

  it('keeps the heading of a table still and the cells of a removed row in line', () => {
    const table = (ids: string[]) => (
      <ListMotion ids={ids}>
        <table>
          <thead />
          <tbody>
            {ids.map((id) => (
              <tr key={id} data-motion-id={id}>
                <td>{id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ListMotion>
    );
    const {rerender} = render(table(['a', 'b']));
    rerender(table(['b']));
    const cell = document.querySelector<HTMLElement>('.motion-ghosts table > tbody > tr > td')!;
    expect(cell.textContent).toBe('a');
    expect(cell.style.width).toBe('200px');

    animate.mockClear();
    rerender(table(['x', 'y']));
    expect(animated().map(({element}) => element.tagName)).toEqual(['TBODY']);
  });

  it('stays still when a refresh brings the same items', () => {
    const {rerender} = render(list(['a', 'b']));
    rerender(list(['a', 'b']));
    expect(animate).not.toHaveBeenCalled();
  });

  it('moves and highlights nothing when the user asked for less motion', () => {
    reduceMotion(true);
    const {rerender} = render(list(['a', 'b']));
    rerender(list(['new', 'b']));
    expect(animate).not.toHaveBeenCalled();
    expect(highlighted()).toEqual([]);
    expect(document.querySelector('.motion-ghosts')).toBeNull();
  });

  it('scrolls to a new item where it is asked to', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const {rerender} = render(list(['a']));
    rerender(list(['a', 'b']));
    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(list(['a', 'b', 'c'], undefined, true));
    expect(scrollIntoView.mock.contexts.map((element) => (element as Element).textContent)).toEqual(['c']);
    expect(scrollIntoView).toHaveBeenLastCalledWith({block: 'nearest', behavior: 'smooth'});

    reduceMotion(true);
    rerender(list(['a', 'b', 'c', 'd'], undefined, true));
    expect(scrollIntoView).toHaveBeenLastCalledWith({block: 'nearest', behavior: 'auto'});
  });

  it('does not scroll away when a filter or a page brings other items', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const {rerender} = render(list(['a'], '1', true));
    rerender(list(['a', 'b'], '2', true));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves nothing behind when the page is left in the middle of it', () => {
    const {rerender, unmount} = render(list(['a', 'b']));
    rerender(list(['b']));
    unmount();
    expect(document.querySelector('.motion-ghosts')).toBeNull();
  });
});
