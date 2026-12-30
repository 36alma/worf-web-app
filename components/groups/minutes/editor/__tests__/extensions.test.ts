// @vitest-environment jsdom
import type {MouseEvent as ReactMouseEvent} from 'react';
import {cleanup, renderHook} from '@testing-library/react';
import {Editor} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import type {SuggestionProps} from '@tiptap/suggestion';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CommandChip, readChip} from '../commandChipExtension';
import {buildMentionExtension, type MentionUser} from '../mentionExtension';
import {useOpenErrorToast} from '../modals/shared';
import {createSuggestionRender} from '../suggestionDropdown';
import {useChipOpener} from '../useChipOpener';

const mocks = vi.hoisted(() => ({searchMentionUsers: vi.fn(), view: vi.fn(), toast: {error: vi.fn()}, listPaletteCommands: vi.fn()}));
const t = vi.hoisted(() => (key: string) => key);
vi.mock('@/lib/api/minutes', () => ({searchMentionUsers: mocks.searchMentionUsers}));
vi.mock('@/lib/api/palette', async (original) => ({...(await original<object>()), listPaletteCommands: mocks.listPaletteCommands}));
vi.mock('../EntityModalProvider', () => ({useEntityModals: () => ({view: mocks.view})}));
vi.mock('react-hot-toast', () => ({default: mocks.toast}));
vi.mock('next-intl', () => ({useTranslations: () => t}));

const chip = '<span data-command-type="task" data-command-id="t1">✓ W-1</span>';
let editor: Editor | undefined;
const edit = (content: string, extension: Parameters<typeof StarterKit.configure>[0] | object) => {
  editor = new Editor({element: document.body.appendChild(document.createElement('div')), extensions: [StarterKit, extension as never], content});
  return editor;
};

afterEach(() => {
  cleanup();
  editor?.destroy();
  editor = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('CommandChip', () => {
  it('is saved as the server keeps it: two data attributes and the label', () => {
    expect(edit(`<p>${chip}</p>`, CommandChip).getHTML()).toBe('<p><span data-command-type="task" data-command-id="t1">W-1</span></p>');
  });
  it('leaves an unknown type as text', () => {
    expect(edit('<p><span data-command-type="create_task" data-command-id="x">old</span></p>', CommandChip).getHTML()).toBe('<p>old</p>');
  });
  it('opens on a click, nothing else does', () => {
    const onOpen = vi.fn();
    const {view} = edit(`<p>text ${chip}</p>`, CommandChip.configure({onOpen}));
    view.dom.querySelector('p')?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(onOpen).not.toHaveBeenCalled();
    view.dom.querySelector('[data-command-id]')?.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
    expect(onOpen).toHaveBeenCalledWith({type: 'task', id: 't1', label: 'W-1'});
  });
  it('is read only when it is whole', () => {
    document.body.innerHTML = '<span data-command-type="task" data-command-id=""></span>';
    expect([readChip(document.body.firstElementChild), readChip(null)]).toEqual([null, null]);
  });
});

it('useChipOpener opens the chip that was clicked', () => {
  document.body.innerHTML = `<p>${chip}</p>`;
  const {result} = renderHook(() => useChipOpener());
  const click = (target: Element | null) => {
    const event = {target, preventDefault: vi.fn()};
    result.current.onContentClick(event as unknown as ReactMouseEvent);
    return event.preventDefault.mock.calls.length;
  };
  expect([click(document.querySelector('p')), click(document.querySelector('span'))]).toEqual([0, 1]);
  expect(mocks.view.mock.calls).toEqual([[{type: 'task', id: 't1', label: '✓ W-1'}]]);
});

describe('mentions', () => {
  const extension = () => buildMentionExtension({groupId: 'g', emptyLabel: 'nobody'});
  const suggestion = () => (extension().options as unknown as {suggestion: {
    items: (props: {query: string}) => Promise<MentionUser[]>;
    command: (props: object) => void;
  }}).suggestion;

  it('are saved with the id of the user', () => {
    const html = '<p><span data-mention-id="u1" data-mention-type="user">@Anna</span></p>';
    expect(edit(html, extension()).getHTML()).toBe(html);
  });
  it('show the id when there is no name', () => {
    expect(edit('<p><span data-mention-id="u1" data-mention-type="user">@</span></p>', extension()).getHTML()).toContain('>@u1<');
  });
  it('are searched for once the typing has stopped', async () => {
    vi.useFakeTimers();
    const users = [{user_id: 'u', username: 'anna', full_name: ''}];
    mocks.searchMentionUsers.mockResolvedValueOnce({data: {users}}).mockResolvedValueOnce({data: {}}).mockRejectedValueOnce(new Error('403'));
    const {items} = suggestion();
    const find = async (query: string) => {
      const found = items({query});
      await vi.advanceTimersByTimeAsync(200);
      return found;
    };
    void items({query: 'a'});
    await vi.advanceTimersByTimeAsync(100);
    expect(await find('an')).toEqual(users);
    expect(mocks.searchMentionUsers.mock.calls).toEqual([[{group_id: 'g', query: 'an', limit: 8}]]);
    expect([await find('x'), await find('y')]).toEqual([[], []]);
  });
  it('take the place of what was typed', () => {
    const current = edit('<p>@an</p>', extension());
    suggestion().command({editor: current, range: {from: 1, to: 4}, props: {user_id: 'u', username: 'anna', full_name: ''}});
    expect(current.getHTML()).toBe('<p><span data-mention-id="u" data-mention-type="user">@anna</span> </p>');
  });
});

describe('the dropdown of suggestions', () => {
  const command = vi.fn();
  const open = (items: string[]) => {
    const dropdown = createSuggestionRender<string>({getLabel: (item) => item, getSubLabel: (item) => (item === 'a' ? 'sub' : undefined), emptyLabel: 'nothing'})();
    const props = (list: string[], rect: object | null = {left: 5, bottom: 10}) => ({items: list, command, clientRect: () => rect}) as unknown as SuggestionProps<string>;
    dropdown.onStart?.(props(items));
    return {
      update: (list: string[]) => dropdown.onUpdate?.(props(list, null)),
      press: (key: string) => dropdown.onKeyDown?.({event: new KeyboardEvent('keydown', {key})} as never),
      exit: () => dropdown.onExit?.({} as never)
    };
  };
  const selected = () => document.querySelector('.is-selected')?.textContent;

  it('stands under the text and goes round with the arrows', () => {
    const {press, exit} = open(['a', 'b']);
    expect(document.querySelector<HTMLElement>('.suggestion-dropdown')?.style).toMatchObject({left: '5px', top: '14px'});
    expect(selected()).toBe('asub');
    press('ArrowDown');
    expect(selected()).toBe('b');
    press('ArrowDown');
    expect(selected()).toBe('asub');
    press('ArrowUp');
    expect(press('Enter')).toBe(true);
    expect(command.mock.calls).toEqual([['b']]);
    expect(press('x')).toBe(false);
    exit();
    expect(document.querySelector('.suggestion-dropdown')).toBeNull();
  });
  it('keeps a choice that exists when the list gets shorter', () => {
    const {press, update} = open(['a', 'b']);
    press('ArrowDown');
    update(['a']);
    expect(selected()).toBe('asub');
    document.querySelector('button')?.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, cancelable: true}));
    expect(command).toHaveBeenCalledWith('a');
  });
  it('says when there is nothing, and closes on Escape', () => {
    const {press, update} = open([]);
    expect(document.querySelector('.suggestion-dropdown')?.textContent).toBe('nothing');
    expect(['ArrowDown', 'ArrowUp', 'Tab', 'Escape'].map(press)).toEqual([true, true, true, true]);
    update(['a']);
    expect(document.querySelector('.suggestion-dropdown')).toBeNull();
    expect(command).not.toHaveBeenCalled();
  });
});

it.each([
  [{response: {status: 404}}, 'editor.flow.not_found'],
  [{status: 403}, 'editor.flow.open_forbidden'],
  [undefined, 'errors.default']
])('useOpenErrorToast says of %j: %s', (error, message) => {
  renderHook(() => useOpenErrorToast()).result.current(error);
  expect(mocks.toast.error).toHaveBeenCalledWith(message);
});

describe('loadPaletteCatalog', () => {
  let load: typeof import('../paletteCatalog').loadPaletteCatalog;
  const task = {name: 'task', actions: [{action: 'create'}]};

  beforeEach(async () => {
    vi.resetModules();
    ({loadPaletteCatalog: load} = await import('../paletteCatalog'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.listPaletteCommands.mockReset();
  });
  afterEach(() => vi.mocked(console.error).mockRestore());

  it('keeps the known commands that can do something', async () => {
    mocks.listPaletteCommands.mockResolvedValue({data: {commands: [task, {name: 'file', actions: []}, {name: 'event'}, {name: 'old', actions: [{}]}]}});
    await expect(load('g')).resolves.toEqual([task]);
  });
  it('asks once for editors that open together, again later or when told to', async () => {
    vi.useFakeTimers();
    mocks.listPaletteCommands.mockResolvedValue({data: {commands: [task]}});
    await Promise.all([load('g'), load('g')]);
    expect(mocks.listPaletteCommands).toHaveBeenCalledTimes(1);
    await load('g', true);
    vi.advanceTimersByTime(5000);
    await load('g');
    expect(mocks.listPaletteCommands).toHaveBeenCalledTimes(3);
  });
  it('has no menu after a failure, and logs it once, but not that of a stranger to the group', async () => {
    mocks.listPaletteCommands.mockRejectedValue({response: {status: 403}});
    await expect(load('stranger')).resolves.toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
    mocks.listPaletteCommands.mockRejectedValue({response: {status: 500}});
    await load('g');
    await load('g', true);
    expect(vi.mocked(console.error).mock.calls).toEqual([['palette/list-commands failed', 500]]);
  });
});
