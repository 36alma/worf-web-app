// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {getEntryName, type FsEntry} from '../entryTypes';
import {useEntrySelection} from '../useEntrySelection';

const open = vi.fn();
const star = vi.fn();

/** The same files in every response, but each time with new ids, as the backend sends them. */
const response = (turn: number, names = ['a', 'b', 'c', 'd']): FsEntry[] =>
  names.map((name) => ({
    kind: 'file',
    id: `${name}~${turn}`,
    original_name: name,
    mime_type: null,
    size_bytes: name.charCodeAt(0),
    scope: 'private',
    uploaded_at: '2026-01-01T00:00:00Z',
    is_owner: true,
    can_share: true,
    folder_id: null,
    is_starred: false
  }));

function List({entries, listed = entries}: {entries: FsEntry[]; listed?: FsEntry[]}) {
  const {selectedEntries, selectAll, handlers} = useEntrySelection(entries, listed);
  return (
    <div {...handlers}>
      {listed.map((entry) => (
        <div key={getEntryName(entry)} data-entry-id={entry.id} onClick={() => open(getEntryName(entry))}>
          {getEntryName(entry)}
          <button onClick={(event) => (event.stopPropagation(), star(getEntryName(entry)))}>star {getEntryName(entry)}</button>
        </div>
      ))}
      <button onClick={selectAll}>all</button>
      <output>{selectedEntries.map(getEntryName).join(' ')}</output>
    </div>
  );
}

const entry = (name: string) => screen.getByText(name, {selector: '[data-entry-id]'});
const selected = () => screen.getByRole('status').textContent;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

const press = (element: Element, init = {}) => fireEvent.pointerDown(element, {pointerType: 'touch', isPrimary: true, clientX: 50, clientY: 50, ...init});
const release = (element: Element, init = {}) => {
  fireEvent.pointerUp(element);
  fireEvent.click(element, {detail: 1, ...init});
};
const hold = (name: string, init = {}) => {
  press(entry(name), init);
  wait(500);
  release(entry(name));
};
const click = (name: string, init = {}) => {
  press(entry(name), init);
  release(entry(name), init);
};

beforeEach(() => {
  vi.useFakeTimers();
  open.mockClear();
  star.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useEntrySelection', () => {
  it.each(['touch', 'mouse'])('selects an entry that is held (%s), and releasing it changes nothing', (pointerType) => {
    render(<List entries={response(0)} />);
    hold('b', {pointerType});
    expect(selected()).toBe('b');
    expect(open).not.toHaveBeenCalled();
  });

  it('opens an entry that is only clicked', () => {
    render(<List entries={response(0)} />);
    press(entry('b'));
    wait(300);
    release(entry('b'));
    wait(500);
    expect(selected()).toBe('');
    expect(open).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('selects with plain clicks while something is selected, and opens again when nothing is', () => {
    render(<List entries={response(0)} />);
    hold('b');
    click('c');
    expect(selected()).toBe('b c');
    click('b');
    click('c');
    expect(selected()).toBe('');
    expect(open).not.toHaveBeenCalled();
    click('c');
    expect(open).toHaveBeenCalledExactlyOnceWith('c');
  });

  it('keeps a selected entry selected when it is held again', () => {
    render(<List entries={response(0)} />);
    hold('b');
    hold('b');
    expect(selected()).toBe('b');
  });

  it.each([
    ['a finger', 'touch', 10, 11],
    ['a mouse', 'mouse', 5, 6]
  ])('lets %s tremble, but not move away', (_, pointerType, near, far) => {
    render(<List entries={response(0)} />);
    press(entry('a'), {pointerType});
    fireEvent.pointerMove(entry('a'), {clientX: 50, clientY: 50 + near});
    wait(500);
    expect(selected()).toBe('a');
    release(entry('a'));

    press(entry('b'), {pointerType});
    fireEvent.pointerMove(entry('b'), {clientX: 50, clientY: 50 + far});
    wait(500);
    expect(selected()).toBe('a');
  });

  it('selects nothing when the list is scrolled or a second finger comes', () => {
    render(<List entries={response(0)} />);
    press(entry('a'));
    fireEvent.pointerCancel(entry('a'));
    wait(500);
    press(entry('a'));
    press(entry('b'), {isPrimary: false});
    wait(500);
    expect(selected()).toBe('');
  });

  it('leaves the controls of an entry alone', () => {
    render(<List entries={response(0)} />);
    const button = screen.getByText('star a');
    press(button);
    wait(500);
    release(button);
    expect(selected()).toBe('');
    hold('b');
    press(button);
    release(button);
    expect(selected()).toBe('b');
    expect(star.mock.calls).toEqual([['a'], ['a']]);
  });

  it('takes a long press reported by the browser for a hold, and shows no menu of the browser', () => {
    render(<List entries={response(0)} />);
    press(entry('a'));
    // `fireEvent` returns false when the default action was prevented.
    expect(fireEvent.contextMenu(entry('a'))).toBe(false);
    expect(selected()).toBe('a');
    wait(500);
    expect(selected()).toBe('a');
  });

  it('leaves the right button of a mouse to the menu', () => {
    render(<List entries={response(0)} />);
    press(entry('a'), {pointerType: 'mouse', button: 2});
    expect(fireEvent.contextMenu(entry('a'))).toBe(true);
    wait(500);
    expect(selected()).toBe('');
  });

  it('selects one more with Ctrl and a range with Shift', () => {
    render(<List entries={response(0)} />);
    click('d', {pointerType: 'mouse', ctrlKey: true});
    click('b', {pointerType: 'mouse', ctrlKey: true});
    expect(selected()).toBe('b d');
    click('c', {pointerType: 'mouse', shiftKey: true});
    expect(selected()).toBe('b c');
    expect(open).not.toHaveBeenCalled();
  });

  it('selects everything that is listed', () => {
    const entries = response(0);
    render(<List entries={entries} listed={entries.slice(0, 2)} />);
    fireEvent.click(screen.getByText('all'));
    expect(selected()).toBe('a b');
  });

  it('knows the selected entries by their new ids, and forgets those that are gone', () => {
    const {rerender} = render(<List entries={response(0)} />);
    hold('b');
    click('c');
    rerender(<List entries={response(1)} />);
    expect(selected()).toBe('b c');
    rerender(<List entries={response(2, ['a', 'c', 'd'])} />);
    expect(selected()).toBe('c');
    click('c');
    expect(selected()).toBe('');
  });

  it('selects the entry held during a reload', () => {
    const {rerender} = render(<List entries={response(0)} />);
    press(entry('b'));
    rerender(<List entries={response(1)} />);
    wait(500);
    expect(selected()).toBe('b');
  });
});
