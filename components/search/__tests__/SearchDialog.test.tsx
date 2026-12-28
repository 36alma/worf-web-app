// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import type {SearchPayload, SearchResult} from '@/lib/api/search';
import {useSearchStore} from '@/lib/store/searchStore';
import messages from '@/messages/hu.json';
import SearchDialog from '../SearchDialog';

const searchAll = vi.fn();
const findSimilar = vi.fn();
const push = vi.fn();
vi.mock('@/lib/api/search', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/search')>()),
  searchAll: (...args: unknown[]) => searchAll(...args),
  findSimilar: (...args: unknown[]) => findSimilar(...args)
}));
vi.mock('next/navigation', () => ({useRouter: () => ({push})}));
vi.mock('@/hooks/useUserGroups', () => ({useUserGroups: () => ({groups: [{id: 'g1', name: 'Admin'}]})}));
vi.mock('../OpenedResult', () => ({default: ({result, open}: {result: SearchResult; open: boolean}) => (open ? <div data-testid="opened">{result.id}</div> : null)}));

const base = {
  snippet: null,
  highlights: {title: [], snippet: []},
  matched_in: 'title',
  group: {id: 'g1', name: 'Admin'},
  score: 0.9,
  updated_at: '2026-12-20T09:12:00Z'
} as const;

const task = (n: number, title = `Feladat ${n}`): SearchResult =>
  ({
    ...base,
    type: 'task',
    id: `t${n}`,
    key: `task-${n}`,
    title,
    extra: {issue_key: `ADM-${n}`, status: 'TODO', priority: 'MEDIUM', task_type: 'TASK', due_at: null, is_archived: false}
  }) as unknown as SearchResult;

const post = {...base, type: 'post', id: 'p1', key: 'post-1', title: 'Admin hírek', extra: {status: 'published', is_global: false}} as unknown as SearchResult;

const answer = (results: SearchResult[], extra: object = {}) => ({
  data: {total: results.length, counts: {}, fuzzy: false, limit: 20, offset: 0, results, ...extra}
});

beforeAll(() => {
  // cmdk measures its list and scrolls to the selected item; jsdom can do neither.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({matches: true}) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <SearchDialog />
    </NextIntlClientProvider>
  );
});

afterEach(() => {
  cleanup();
  useSearchStore.setState({isOpen: false, similarTo: null});
  vi.clearAllMocks();
});

const openSearch = () => act(() => useSearchStore.getState().open());
const field = () => screen.getByRole<HTMLInputElement>('combobox');
const type = (value: string) => fireEvent.change(field(), {target: {value}});
const lastPayload = () => searchAll.mock.lastCall?.[0] as SearchPayload;

describe('SearchDialog', () => {
  it('waits for the typing to stop, then sends one request', async () => {
    searchAll.mockResolvedValue(answer([task(1)]));
    openSearch();
    type('ad');
    type('admin');
    await screen.findByText('Feladat 1');
    expect(searchAll).toHaveBeenCalledTimes(1);
    expect(lastPayload()).toEqual({query: 'admin', limit: 20, offset: 0});
  });

  it('aborts the request that a newer one replaces', async () => {
    searchAll.mockReturnValue(new Promise(() => undefined));
    openSearch();
    type('ad');
    await waitFor(() => expect(searchAll).toHaveBeenCalledTimes(1));
    const signal = searchAll.mock.lastCall?.[1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    type('admin');
    expect(signal.aborted).toBe(true);
  });

  it('turns a sign at the start into the type, and Backspace takes it back', async () => {
    searchAll.mockResolvedValue(answer([]));
    openSearch();
    type('#');
    expect(field().value).toBe('');
    expect(screen.getByRole('button', {name: 'Feladatok', pressed: true})).toBeTruthy();

    type('admin');
    await waitFor(() => expect(lastPayload()).toMatchObject({query: 'admin', types: ['task']}));

    type('');
    fireEvent.keyDown(field(), {key: 'Backspace'});
    expect(screen.getByRole('button', {name: 'Mind', pressed: true})).toBeTruthy();
  });

  it('writes out titles as text, never as HTML', async () => {
    const title = '<img src=x onerror=alert(1)> Admin';
    searchAll.mockResolvedValue(answer([{...task(1, title), highlights: {title: [[29, 34]], snippet: []}} as SearchResult]));
    openSearch();
    type('admin');
    const option = await screen.findByRole('option');
    expect(option.textContent).toContain(title);
    expect(option.querySelector('img')).toBeNull();
    expect(option.querySelector('mark')?.textContent).toBe('Admin');
  });

  it('opens a task over the search, and goes to the page of a post', async () => {
    searchAll.mockResolvedValue(answer([task(1), post]));
    openSearch();
    type('admin');
    fireEvent.click(await screen.findByText('Feladat 1'));
    expect(screen.getByTestId('opened').textContent).toBe('t1');
    expect(useSearchStore.getState().isOpen).toBe(true);

    fireEvent.click(screen.getByText('Admin hírek'));
    expect(push).toHaveBeenCalledWith('/hu/groups/g1/posts/p1');
    expect(useSearchStore.getState().isOpen).toBe(false);
  });

  it('does not open a result of the previous text with Enter', async () => {
    searchAll.mockResolvedValueOnce(answer([post])).mockReturnValue(new Promise(() => undefined));
    openSearch();
    type('admin');
    await screen.findByText('Admin hírek');
    type('szerver');
    fireEvent.keyDown(field(), {key: 'Enter'});
    expect(push).not.toHaveBeenCalled();
  });

  it('adds the next page without repeating what is shown', async () => {
    searchAll.mockResolvedValueOnce(answer([task(1), task(2)], {total: 3})).mockResolvedValueOnce(answer([task(2), task(3)], {total: 3}));
    openSearch();
    type('feladat');
    fireEvent.click(await screen.findByText('Több találat'));
    await screen.findByText('Feladat 3');
    expect(lastPayload().offset).toBe(2);
    expect(screen.getAllByText(/^Feladat \d$/)).toHaveLength(3);
    expect(screen.queryByText('Több találat')).toBeNull();
  });

  it('sends the filters', async () => {
    searchAll.mockResolvedValue(answer([]));
    openSearch();
    type('admin');
    fireEvent.click(screen.getByRole('button', {name: 'Szűrők'}));
    fireEvent.click(screen.getByRole('button', {name: 'Csak a sajátjaim'}));
    fireEvent.click(screen.getByRole('button', {name: 'Archiváltak is'}));
    await waitFor(() => expect(lastPayload()).toMatchObject({mine: true, include_archived: true}));
  });

  it('tells why it failed and can try again', async () => {
    searchAll.mockRejectedValueOnce({response: {status: 429}}).mockResolvedValue(answer([task(1)]));
    openSearch();
    type('admin');
    await screen.findByText(messages.search.errors.api['429']);
    fireEvent.click(screen.getByRole('button', {name: 'Újra'}));
    await screen.findByText('Feladat 1');
  });

  it('lists what is similar to an item, until a text is typed', async () => {
    findSimilar.mockResolvedValue(answer([task(7)]));
    searchAll.mockResolvedValue(answer([task(1)]));
    act(() => useSearchStore.getState().openSimilar({type: 'file', id: 'f1', title: 'Szerződés.pdf'}));
    await screen.findByText('Feladat 7');
    expect(screen.getByText('Hasonló ehhez: Szerződés.pdf')).toBeTruthy();
    expect(findSimilar.mock.lastCall?.[0]).toEqual({type: 'file', id: 'f1', types: ['task', 'post', 'minutes', 'file', 'group'], limit: 20});

    type('admin');
    await screen.findByText('Feladat 1');
    expect(screen.queryByText('Hasonló ehhez: Szerződés.pdf')).toBeNull();
  });

  it('starts over when it is opened from an item while it is open', async () => {
    findSimilar.mockResolvedValue(answer([]));
    searchAll.mockResolvedValue(answer([task(1)]));
    openSearch();
    type('admin');
    await screen.findByText('Feladat 1');
    act(() => useSearchStore.getState().openSimilar({type: 'task', id: 't1', title: 'Feladat 1'}));
    await screen.findByText(messages.search.no_similar);
    expect(field().value).toBe('');
  });
});
