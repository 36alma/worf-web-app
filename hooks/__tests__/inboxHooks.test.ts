// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useInboxList} from '../useInboxList';
import {useInboxUnreadCount} from '../useInboxUnreadCount';
import {usePendingPolls} from '../usePendingPolls';

const api = vi.hoisted(() => ({
  listInbox: vi.fn(), countInboxUnread: vi.fn(), archiveInboxItems: vi.fn(), actionInboxItem: vi.fn(), deleteInboxItems: vi.fn(), markInboxRead: vi.fn()
}));
const getPoll = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/notifications', () => api);
vi.mock('@/lib/api/polls', () => ({getPoll}));

const status = (code: number, data = {}) => ({response: {status: code, data}});

beforeEach(() => {
  Object.values(api).forEach((call) => call.mockReset().mockResolvedValue({data: {}}));
  getPoll.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useInboxList', () => {
  beforeEach(() => api.listInbox.mockResolvedValue({data: {items: [{notification_id: 'n1', read: false}, {notification_id: 'n2', read: false}]}}));

  const render = async () => {
    const {result} = renderHook(() => useInboxList({filter: 'unread'}));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    return result;
  };

  it('asks for its filter', async () => {
    await render();
    expect(api.listInbox).toHaveBeenCalledWith({filter: 'unread', category: null, load_number: 20});
  });

  it('loads the list again after each change', async () => {
    const result = await render();
    await act(() => result.current.markRead(['n1'], true));
    await act(() => result.current.toggleArchive(['n1'], true));
    await act(() => result.current.remove(['n1']));
    expect(api.markInboxRead).toHaveBeenCalledWith({notification_ids: ['n1'], read: true});
    expect(api.archiveInboxItems).toHaveBeenCalledWith({notification_ids: ['n1'], archived: true});
    expect(api.deleteInboxItems).toHaveBeenCalledWith({notification_ids: ['n1']});
    expect(api.listInbox).toHaveBeenCalledTimes(4);
  });

  it('sends nothing for no items', async () => {
    const result = await render();
    await act(async () => {
      await Promise.all([result.current.markRead([], true), result.current.toggleArchive([], true), result.current.remove([])]);
    });
    expect([api.markInboxRead, api.archiveInboxItems, api.deleteInboxItems].flatMap(({mock}) => mock.calls)).toEqual([]);
    expect(api.listInbox).toHaveBeenCalledTimes(1);
  });

  it('shows the outcome of an action', async () => {
    const result = await render();
    api.actionInboxItem.mockResolvedValue({data: {result: 'ACCEPTED'}});
    await act(async () => expect(await result.current.performAction('n1', 'ACCEPT')).toEqual({result: 'ACCEPTED'}));
    expect(result.current.items?.[0]).toMatchObject({read: true, action: {status: 'COMPLETED', result: 'ACCEPTED'}});
    await act(async () => void (await result.current.performAction('n2', 'OPEN')));
    expect(result.current.items?.[1]).toEqual({notification_id: 'n2', read: true});
  });

  it.each([
    [status(403), {status: 'FORBIDDEN', result: null}],
    [status(409, {status: 'COMPLETED', result: 'DECLINED'}), {status: 'COMPLETED', result: 'DECLINED'}],
    [status(409), {status: 'EXPIRED', result: null}]
  ])('shows why an action cannot be done: %j', async (error, action) => {
    const result = await render();
    api.actionInboxItem.mockRejectedValue(error);
    await act(() => expect(result.current.performAction('n1', 'ACCEPT')).rejects.toBe(error));
    expect(result.current.items?.[0].action).toMatchObject(action);
  });

  it('drops an item that is gone, and leaves the list alone on another failure', async () => {
    const result = await render();
    api.actionInboxItem.mockRejectedValue(new Error('network'));
    await act(() => expect(result.current.performAction('n1', 'ACCEPT')).rejects.toThrow('network'));
    expect(result.current.items).toHaveLength(2);
    api.actionInboxItem.mockRejectedValue(status(404));
    await act(() => expect(result.current.performAction('n1', 'ACCEPT')).rejects.toBeDefined());
    expect(result.current.items?.map((item) => item.notification_id)).toEqual(['n2']);
  });
});

describe('useInboxUnreadCount', () => {
  it('asks again every minute, and at once when told to', async () => {
    vi.useFakeTimers();
    api.countInboxUnread.mockResolvedValue({data: {unread: 3}});
    const {result, unmount} = renderHook(() => useInboxUnreadCount());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current).toMatchObject({unread: 3, loading: false, failed: false});
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api.countInboxUnread).toHaveBeenCalledTimes(2);
    api.countInboxUnread.mockResolvedValue({data: null});
    act(() => result.current.refetch());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.unread).toBe(0);
    unmount();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.countInboxUnread).toHaveBeenCalledTimes(3);
  });
  it('keeps the number when it cannot ask', async () => {
    api.countInboxUnread.mockResolvedValue({data: {unread: 3}});
    const {result, rerender} = renderHook((refreshKey: number) => useInboxUnreadCount({refreshKey}), {initialProps: 0});
    await waitFor(() => expect(result.current.unread).toBe(3));
    api.countInboxUnread.mockRejectedValue(new Error('500'));
    rerender(1);
    await waitFor(() => expect(result.current).toMatchObject({unread: 3, failed: true, loading: false}));
  });
  it('asks nothing when switched off', () => {
    renderHook(() => useInboxUnreadCount({enabled: false}));
    expect(api.countInboxUnread).not.toHaveBeenCalled();
  });
});

describe('usePendingPolls', () => {
  const poll = (id: string, group: string) => ({group_id: 'g', group_name: group, entity: {type: 'poll', id}});
  const answers: Record<string, object> = {
    waiting: {id: 'p', status: 'ACTIVE', options: []},
    closed: {id: 'p', status: 'CLOSED', options: []},
    voted: {id: 'p', status: 'ACTIVE', has_voted: true, options: []}
  };
  beforeEach(() => {
    api.listInbox.mockResolvedValue({data: {items: [poll('waiting', 'A'), poll('waiting2', 'B'), poll('closed', 'A'), poll('gone', 'A')]}});
    getPoll.mockImplementation(async ({poll_id}: {poll_id: string}) => {
      if (poll_id === 'gone') throw status(404);
      return {data: answers[poll_id.replace(/\d$/, '')]};
    });
  });

  it('counts the polls that still wait for a vote', async () => {
    const {result} = renderHook(() => usePendingPolls());
    await waitFor(() => expect(result.current.total).toBe(2));
  });
  it('counts those of one group by its name', async () => {
    const {result} = renderHook(() => usePendingPolls({groupName: 'B'}));
    await waitFor(() => expect(result.current.total).toBe(1));
  });
  it('is none when the inbox cannot be read, or when switched off', async () => {
    const {result, rerender} = renderHook((refreshKey: string) => usePendingPolls({refreshKey}), {initialProps: 'a'});
    await waitFor(() => expect(result.current.total).toBe(2));
    api.listInbox.mockRejectedValue(new Error('500'));
    rerender('b');
    await waitFor(() => expect(result.current.total).toBe(0));
    api.listInbox.mockClear();
    renderHook(() => usePendingPolls({enabled: false}));
    expect(api.listInbox).not.toHaveBeenCalled();
  });
  it('looks again every minute', async () => {
    vi.useFakeTimers();
    renderHook(() => usePendingPolls());
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api.listInbox).toHaveBeenCalledTimes(2);
  });
});
