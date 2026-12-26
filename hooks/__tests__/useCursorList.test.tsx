// @vitest-environment jsdom
import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {useCursorList, type CursorPageParams} from '../useCursorList';

/** A server with `total` numbered items; the cursor is the number of the last one given. */
const serverWith = (total: number) => {
  const state = {total};
  const fetchPage = vi.fn(async ({before, load_number}: CursorPageParams) => {
    const start = before ? Number(before) : 0;
    const items = Array.from({length: Math.min(load_number, state.total - start)}, (_, index) => start + index + 1);
    const end = start + items.length;
    return {data: {items, next_before: end < state.total ? String(end) : null}};
  });
  return {state, fetchPage};
};

interface Props {
  fetchPage: Parameters<typeof useCursorList<number>>[0]['fetchPage'];
  scope?: string;
  refreshKey?: number;
}
const setup = (initialProps: Props, pageSize = 2) =>
  renderHook(({fetchPage, scope = 'all', refreshKey}: Props) => useCursorList<number>({fetchPage, scope, refreshKey, pageSize}), {initialProps});

describe('useCursorList', () => {
  it('appends the next page after the cursor', async () => {
    const {fetchPage} = serverWith(3);
    const {result} = setup({fetchPage});
    expect(result.current).toMatchObject({items: null, loading: true});
    await waitFor(() => expect(result.current).toMatchObject({items: [1, 2], pages: 1, hasMore: true, loading: false}));
    await act(() => result.current.loadMore());
    expect(result.current).toMatchObject({items: [1, 2, 3], pages: 2, hasMore: false, loadingMore: false});
    expect(fetchPage).toHaveBeenLastCalledWith({before: '2', load_number: 2});
  });

  it('reloads everything that is shown, in as many requests as that takes', async () => {
    const {fetchPage} = serverWith(200);
    const {result} = setup({fetchPage}, 40);
    await waitFor(() => expect(result.current.items).toHaveLength(40));
    await act(() => result.current.loadMore());
    fetchPage.mockClear();
    await act(() => result.current.reload());
    expect(fetchPage.mock.calls).toEqual([[{load_number: 50}], [{before: '50', load_number: 30}]]);
    expect(result.current).toMatchObject({pages: 2, hasMore: true, loading: false});
    expect(result.current.items).toHaveLength(80);
  });

  it('keeps the items while it reloads, and when that fails', async () => {
    const {state, fetchPage} = serverWith(2);
    const {result, rerender} = setup({fetchPage, refreshKey: 0});
    await waitFor(() => expect(result.current.items).toEqual([1, 2]));
    state.total = 1;
    rerender({fetchPage, refreshKey: 1});
    expect(result.current).toMatchObject({items: [1, 2], loading: true});
    await waitFor(() => expect(result.current).toMatchObject({items: [1], loading: false, error: null}));

    const offline = new Error('offline');
    fetchPage.mockRejectedValueOnce(offline);
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({items: [1], loading: false, error: offline});

    act(() => void result.current.reload());
    expect(result.current).toMatchObject({loading: true, error: null});
    await waitFor(() => expect(result.current).toMatchObject({loading: false, error: null}));
  });

  it('starts over with another scope and drops the late answer of the previous one', async () => {
    let answerLate: (page: {data: {items: number[]}}) => void = () => undefined;
    const slow = () => new Promise<{data: {items: number[]}}>((resolve) => (answerLate = resolve));
    const {result, rerender} = setup({fetchPage: slow, scope: 'all'});
    rerender({fetchPage: async () => ({data: {items: [7]}}), scope: 'unread'});
    await waitFor(() => expect(result.current.items).toEqual([7]));
    await act(async () => answerLate({data: {items: [1]}}));
    expect(result.current).toMatchObject({items: [7], loading: false});
  });

  it('passes on the error of loading more, and can try again', async () => {
    const {fetchPage} = serverWith(3);
    const {result} = setup({fetchPage});
    await waitFor(() => expect(result.current.items).toEqual([1, 2]));
    fetchPage.mockRejectedValueOnce(new Error('offline'));
    await act(() => expect(result.current.loadMore()).rejects.toThrow('offline'));
    expect(result.current).toMatchObject({items: [1, 2], loadingMore: false});
    await act(() => result.current.loadMore());
    expect(result.current.items).toEqual([1, 2, 3]);
  });

  it('changes items in place', async () => {
    const {fetchPage} = serverWith(2);
    const {result} = setup({fetchPage});
    await waitFor(() => expect(result.current.items).toEqual([1, 2]));
    act(() => result.current.updateItems((items) => items.map((item) => item * 10)));
    expect(result.current.items).toEqual([10, 20]);
  });
});
