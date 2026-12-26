// @vitest-environment jsdom
import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {useReloadable} from '../useReloadable';

interface Props {
  load: () => Promise<string>;
  scope: string;
}
const setup = (load: Props['load'], scope = 'all') =>
  renderHook(({load, scope}: Props) => useReloadable(load, scope), {initialProps: {load, scope}});

/** A load that answers when told to. */
const pending = () => {
  let answer: (value: string) => void = () => undefined;
  const load = vi.fn(() => new Promise<string>((resolve) => (answer = resolve)));
  return {load, answer: (value: string) => act(async () => answer(value))};
};

describe('useReloadable', () => {
  it('loads at once, and again when what to load changes', async () => {
    const {result, rerender} = setup(async () => 'posts');
    expect(result.current).toMatchObject({data: null, isLoading: true, isInitialLoading: true});
    await waitFor(() => expect(result.current).toMatchObject({data: 'posts', isLoading: false, isInitialLoading: false}));
    rerender({load: async () => 'drafts', scope: 'draft'});
    await waitFor(() => expect(result.current.data).toBe('drafts'));
  });

  it('keeps showing the last answer while the next one is loading', async () => {
    const {result, rerender} = setup(async () => 'posts');
    await waitFor(() => expect(result.current.data).toBe('posts'));
    const next = pending();
    rerender({load: next.load, scope: 'draft'});
    expect(result.current).toMatchObject({data: 'posts', isLoading: true, isInitialLoading: false});
    await next.answer('drafts');
    expect(result.current).toMatchObject({data: 'drafts', isLoading: false});
  });

  it('ignores an answer that a newer load has overtaken', async () => {
    const slow = pending();
    const {result, rerender} = setup(slow.load);
    rerender({load: async () => 'drafts', scope: 'draft'});
    await waitFor(() => expect(result.current.data).toBe('drafts'));
    await slow.answer('posts');
    expect(result.current).toMatchObject({data: 'drafts', isLoading: false});
  });

  it('keeps the last answer when a reload fails, but not as the answer to another question', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('posts').mockRejectedValue(new Error('offline'));
    const {result, rerender} = setup(load);
    await waitFor(() => expect(result.current.data).toBe('posts'));
    await act(() => result.current.reload());
    expect(result.current).toMatchObject({data: 'posts', isLoading: false});

    rerender({load: () => Promise.reject(new Error('offline')), scope: 'draft'});
    await waitFor(() => expect(result.current).toMatchObject({data: null, isLoading: false, isInitialLoading: false}));
  });

  it('changes what is shown in place', async () => {
    const {result} = setup(async () => 'posts');
    act(() => result.current.update((data) => `${data}!`));
    expect(result.current.data).toBeNull();
    await waitFor(() => expect(result.current.data).toBe('posts'));
    act(() => result.current.update((data) => `${data}!`));
    expect(result.current.data).toBe('posts!');
  });

  it('reloads what is shown now, even when called from an older render', async () => {
    const {result, rerender} = setup(async () => 'posts');
    await waitFor(() => expect(result.current.data).toBe('posts'));
    const reloadOfOlderRender = result.current.reload;
    const drafts = vi.fn(async () => 'drafts');
    rerender({load: drafts, scope: 'draft'});
    await waitFor(() => expect(result.current.data).toBe('drafts'));
    await act(() => reloadOfOlderRender());
    expect(drafts).toHaveBeenCalledTimes(2);
    expect(result.current.data).toBe('drafts');
  });
});
