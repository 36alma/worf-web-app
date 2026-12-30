// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {dashboardTaskKey} from '@/lib/utils/dashboardTasks';
import {useActivityFeed} from '../useActivityFeed';
import {useDashboardSummary} from '../useDashboardSummary';
import {useMyTasks, type MyTasksFilter} from '../useMyTasks';
import {UPCOMING_WINDOW_DAYS, useUpcomingEvents} from '../useUpcomingEvents';

const api = vi.hoisted(() => ({
  getDashboardActivity: vi.fn(), getDashboardSummary: vi.fn(), listAllTasks: vi.fn(), listUpcomingEvents: vi.fn()
}));
vi.mock('@/lib/api/dashboard', () => api);

const tooMany = {response: {status: 429}};
const task = (id: string) => ({id, issue_key: id, summary: id, group_id: 'g%3D', group_name: 'G', created_at: '2026-01-01', status: 'TODO'}) as never;

beforeEach(() => Object.values(api).forEach((call) => call.mockReset()));
afterEach(cleanup);

describe('useDashboardSummary', () => {
  it('keeps the last good answer when the next one fails or is something else', async () => {
    api.getDashboardSummary.mockResolvedValue({data: {group_count: 2}});
    const {result, rerender} = renderHook((refreshKey: number) => useDashboardSummary({refreshKey}), {initialProps: 0});
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current).toEqual({summary: {group_count: 2}, loading: false, failed: false}));
    api.getDashboardSummary.mockRejectedValue(new Error('500'));
    rerender(1);
    await waitFor(() => expect(result.current).toEqual({summary: {group_count: 2}, loading: false, failed: true}));
    api.getDashboardSummary.mockResolvedValue({data: '<html>'});
    rerender(2);
    await waitFor(() => expect(result.current).toMatchObject({loading: false, failed: true, summary: {group_count: 2}}));
  });
  it('asks nothing while nobody is signed in', () => {
    renderHook(() => useDashboardSummary({enabled: false}));
    expect(api.getDashboardSummary).not.toHaveBeenCalled();
  });
});

describe('useMyTasks', () => {
  const render = () => renderHook((filter: MyTasksFilter) => useMyTasks({filter}), {initialProps: 'open'});

  it('asks for the open or the overdue ones, and never shows those of the other filter', async () => {
    api.listAllTasks.mockResolvedValue({data: {tasks: [task('a')], total_tasks: 12}});
    const {result, rerender} = render();
    await waitFor(() => expect(result.current.total).toBe(12));
    expect(result.current.tasks?.[0].group_id).toBe('g=');
    expect(api.listAllTasks).toHaveBeenLastCalledWith({load_number: 10, scope: 'assigned_to_me', exclude_done: true});
    rerender('overdue');
    expect(result.current).toMatchObject({tasks: null, total: 0, loading: true});
    expect(api.listAllTasks).toHaveBeenLastCalledWith({load_number: 10, scope: 'assigned_to_me', overdue_only: true});
    await waitFor(() => expect(result.current.tasks).toHaveLength(1));
  });
  it('changes one task in place', async () => {
    api.listAllTasks.mockResolvedValue({data: {tasks: [task('a'), task('b')]}});
    const {result} = render();
    act(() => result.current.patchTask('any', {summary: 'nothing to change yet'}));
    await waitFor(() => expect(result.current.total).toBe(2));
    act(() => result.current.patchTask(dashboardTaskKey(task('b')), {summary: 'B'}));
    expect(result.current.tasks?.map(({summary}) => summary)).toEqual(['a', 'B']);
  });
  it('tells a rate limit from another failure, and can try again', async () => {
    api.listAllTasks.mockRejectedValue(tooMany);
    const {result} = render();
    await waitFor(() => expect(result.current).toMatchObject({failed: true, rateLimited: true}));
    api.listAllTasks.mockRejectedValue(new Error('500'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({failed: true, rateLimited: false, loading: false}));
    api.listAllTasks.mockResolvedValue({data: {}});
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({failed: false, tasks: []}));
  });
  it('asks nothing when switched off', () => {
    renderHook(() => useMyTasks({filter: 'open', enabled: false}));
    expect(api.listAllTasks).not.toHaveBeenCalled();
  });
});

describe('useUpcomingEvents', () => {
  it('asks for the days that the number on the card covers', async () => {
    api.listUpcomingEvents.mockResolvedValue({data: {events: [{group_id: 'g%3D'}], total_events: 9}});
    const {result} = renderHook(() => useUpcomingEvents());
    await waitFor(() => expect(result.current).toMatchObject({events: [{group_id: 'g='}], total: 9, loading: false}));
    const {from, to, load_number} = api.listUpcomingEvents.mock.calls[0][0] as {from: string; to: string; load_number: number};
    expect(Date.parse(to) - Date.parse(from)).toBe(UPCOMING_WINDOW_DAYS * 24 * 3600 * 1000);
    expect(load_number).toBe(8);
  });
  it('tells about a rate limit, and can try again', async () => {
    api.listUpcomingEvents.mockRejectedValue(tooMany);
    const {result} = renderHook(() => useUpcomingEvents());
    await waitFor(() => expect(result.current).toMatchObject({failed: true, rateLimited: true, events: null}));
    api.listUpcomingEvents.mockResolvedValue({data: {}});
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({failed: false, rateLimited: false, events: [], total: 0}));
  });
  it('asks nothing when switched off', () => {
    renderHook(() => useUpcomingEvents({enabled: false}));
    expect(api.listUpcomingEvents).not.toHaveBeenCalled();
  });
});

describe('useActivityFeed', () => {
  it('pages by the cursor of the last answer', async () => {
    api.getDashboardActivity.mockResolvedValueOnce({data: {items: [{type: 'a'}], next_before: 'c1'}});
    const {result} = renderHook(() => useActivityFeed({filter: 'task', groupId: 'g', pageSize: 1}));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(api.getDashboardActivity).toHaveBeenLastCalledWith({load_number: 1, types: ['task'], group_id: 'g'});
    api.getDashboardActivity.mockResolvedValueOnce({data: {items: [{type: 'b'}], next_before: null}});
    await act(() => result.current.loadMore());
    expect(api.getDashboardActivity).toHaveBeenLastCalledWith({before: 'c1', load_number: 1, types: ['task'], group_id: 'g'});
    expect(result.current).toMatchObject({items: [{type: 'a'}, {type: 'b'}], hasMore: false, failed: false, pages: 2});
  });
  it('tells about a rate limit', async () => {
    api.getDashboardActivity.mockRejectedValue(tooMany);
    const {result} = renderHook(() => useActivityFeed({filter: 'all'}));
    await waitFor(() => expect(result.current).toMatchObject({failed: true, rateLimited: true, items: null}));
    expect(api.getDashboardActivity.mock.calls[0][0]).toMatchObject({types: null, group_id: null});
  });
});
