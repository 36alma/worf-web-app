// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePagedDualList } from '../usePagedDualList';

describe('usePagedDualList', () => {
  it('loads the first page on mount', async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      listA: ['a1'], listB: ['b1', 'b2'], totalA: 1, totalB: 5, offset: 0, limit: 2,
    });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.listA).toEqual(['a1']);
    expect(result.current.listB).toEqual(['b1', 'b2']);
    expect(fetchPage).toHaveBeenCalledWith(0, 2);
  });

  it('appends (does not replace) on loadMore', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({ listA: ['a1'], listB: ['b1', 'b2'], totalA: 1, totalB: 5, offset: 0, limit: 2 })
      .mockResolvedValueOnce({ listA: [], listB: ['b3', 'b4'], totalA: 1, totalB: 5, offset: 2, limit: 2 });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    result.current.loadMore();
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.listB).toEqual(['b1', 'b2', 'b3', 'b4']));
    expect(result.current.listA).toEqual(['a1']);
    expect(fetchPage).toHaveBeenLastCalledWith(2, 2);
  });

  it('reports hasMore correctly once both lists are exhausted', async () => {
    const fetchPage = vi.fn().mockResolvedValue({ listA: ['a1'], listB: ['b1'], totalA: 1, totalB: 1, offset: 0, limit: 2 });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(false);
  });

  it('replaces (does not append) when reset() is called', async () => {
    const fetchPage = vi.fn().mockResolvedValue({ listA: ['a1'], listB: ['b1'], totalA: 1, totalB: 1, offset: 0, limit: 2 });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    void result.current.reset();
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    expect(result.current.listA).toEqual(['a1']);
  });

  it('reloads every page that is on screen, so a refresh never shortens the list', async () => {
    const rows = ['b1', 'b2', 'b3', 'b4', 'b5'];
    const fetchPage = vi.fn(async (offset: number, limit: number) => ({
      listA: [], listB: rows.slice(offset, offset + limit), totalA: 0, totalB: rows.length,
    }));
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loadedCount).toBe(4));

    rows.shift();
    await act(() => result.current.reset());
    expect(result.current.listB).toEqual(['b2', 'b3', 'b4', 'b5']);
    expect(result.current.loadedCount).toBe(4);
    expect(result.current.hasMore).toBe(false);
  });

  it('tells the first load from a reload, so an empty list does not turn into a placeholder again', async () => {
    const fetchPage = vi.fn().mockResolvedValue({ listA: [], listB: [], totalA: 0, totalB: 0 });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    expect(result.current.isInitialLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let reload: Promise<void> | undefined;
    act(() => { reload = result.current.reset(); });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isInitialLoading).toBe(false);
    await act(() => reload!);
  });

  it('loses neither the reload nor the click when more is asked for during a reload', async () => {
    let rows = ['b1', 'b2', 'b3', 'b4'];
    let release: () => void = () => undefined;
    let held: Promise<void> | null = null;
    const fetchPage = vi.fn(async (offset: number, limit: number) => {
      const listB = rows.slice(offset, offset + limit);
      if (held) await held;
      return { listA: [], listB, totalA: 0, totalB: rows.length };
    });
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    held = new Promise((resolve) => { release = resolve; });
    rows = ['b2', 'b3', 'b4'];
    act(() => void result.current.reset());
    expect(result.current.isLoadingMore).toBe(false);
    act(() => result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);
    await act(async () => release());
    expect(result.current.listB).toEqual(['b2', 'b3', 'b4']);
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('discards the answer of a load that a newer one has overtaken', async () => {
    const answers: Array<(value: unknown) => void> = [];
    const fetchPage = vi.fn(() => new Promise((resolve) => { answers.push(resolve); }));
    const { result } = renderHook(() => usePagedDualList(fetchPage as never, 2, []));
    await waitFor(() => expect(answers).toHaveLength(1));
    act(() => void result.current.reset());
    await waitFor(() => expect(answers).toHaveLength(2));

    await act(async () => answers[1]({ listA: ['new'], listB: [], totalA: 1, totalB: 0 }));
    await act(async () => answers[0]({ listA: ['old'], listB: [], totalA: 1, totalB: 0 }));
    expect(result.current.listA).toEqual(['new']);
    expect(result.current.isLoading).toBe(false);
  });

  it('keeps what is on screen when a load fails', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({ listA: ['a1'], listB: ['b1', 'b2'], totalA: 1, totalB: 5 })
      .mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => usePagedDualList(fetchPage, 2, []));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(() => result.current.reset());
    await act(async () => result.current.loadMore());
    expect(result.current.listA).toEqual(['a1']);
    expect(result.current.listB).toEqual(['b1', 'b2']);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasMore).toBe(true);
  });
});
