// @vitest-environment jsdom
import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {useBusyKeys} from '../useBusyKeys';

/** An action that ends when told to. */
const deferred = () => {
  let finish: () => void = () => undefined;
  const action = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  return {action, finish: () => act(async () => finish())};
};

describe('useBusyKeys', () => {
  it('marks the items until the action is over', async () => {
    const {result} = renderHook(() => useBusyKeys());
    const {action, finish} = deferred();
    act(() => void result.current.runBusy(['a', 'b'], action));
    expect([...result.current.busyKeys]).toEqual(['a', 'b']);
    await finish();
    expect(result.current.busyKeys.size).toBe(0);
  });

  it('does not start a second action on an item that is busy', async () => {
    const {result} = renderHook(() => useBusyKeys());
    const first = deferred();
    const second = deferred();
    act(() => void result.current.runBusy(['a'], first.action));
    act(() => void result.current.runBusy(['a'], second.action));
    expect(second.action).not.toHaveBeenCalled();
    await first.finish();
    act(() => void result.current.runBusy(['a'], second.action));
    expect(second.action).toHaveBeenCalledOnce();
  });

  it('frees the items when the action throws', async () => {
    const {result} = renderHook(() => useBusyKeys());
    await act(async () => {
      await expect(result.current.runBusy(['a'], () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    });
    expect(result.current.busyKeys.size).toBe(0);
  });
});
