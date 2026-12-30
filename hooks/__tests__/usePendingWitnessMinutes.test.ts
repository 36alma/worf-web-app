// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const api = vi.hoisted(() => ({getUserGroups: vi.fn(), listAllPendingWitnessMinutes: vi.fn()}));
vi.mock('@/lib/api/groups', () => ({getUserGroups: api.getUserGroups}));
vi.mock('@/lib/api/minutes', () => ({listAllPendingWitnessMinutes: api.listAllPendingWitnessMinutes}));

describe('usePendingWitnessMinutes', () => {
  let usePendingWitnessMinutes: typeof import('../usePendingWitnessMinutes').usePendingWitnessMinutes;

  beforeEach(async () => {
    // The names of the groups are kept in the module.
    vi.resetModules();
    ({usePendingWitnessMinutes} = await import('../usePendingWitnessMinutes'));
    api.getUserGroups.mockReset().mockResolvedValue({data: [{group_id: 'g=', group_name: 'Group'}]});
    api.listAllPendingWitnessMinutes.mockReset().mockResolvedValue({data: {minutes: [{id: 'm', group_id: 'g%3D'}], total_minutes: 4}});
  });
  afterEach(cleanup);

  it('counts all of them, not only the loaded ones', async () => {
    const {result} = renderHook(() => usePendingWitnessMinutes({loadNumber: 1}));
    await waitFor(() => expect(result.current).toMatchObject({total: 4, minutes: [{id: 'm', group_id: 'g='}], loading: false}));
    expect(api.listAllPendingWitnessMinutes).toHaveBeenCalledWith({page_number: 1, load_number: 1});
    expect(api.getUserGroups).not.toHaveBeenCalled();
  });

  it('looks up the names of the groups once', async () => {
    const {result} = renderHook(() => usePendingWitnessMinutes({withGroupNames: true}));
    await waitFor(() => expect(result.current.groupNames).toEqual({'g=': 'Group'}));
    const second = renderHook(() => usePendingWitnessMinutes({withGroupNames: true}));
    await waitFor(() => expect(second.result.current.groupNames).toEqual({'g=': 'Group'}));
    expect(api.getUserGroups).toHaveBeenCalledTimes(1);
  });

  it('does not look up names that came with the minutes', async () => {
    api.listAllPendingWitnessMinutes.mockResolvedValue({data: {minutes: [{id: 'm', group_id: 'g', group_name: 'G'}]}});
    const {result} = renderHook(() => usePendingWitnessMinutes({withGroupNames: true}));
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(api.getUserGroups).not.toHaveBeenCalled();
  });

  it('is empty after a failure', async () => {
    api.getUserGroups.mockRejectedValue(new Error('500'));
    const {result, rerender} = renderHook((refreshKey: string) => usePendingWitnessMinutes({withGroupNames: true, refreshKey}), {initialProps: 'a'});
    await waitFor(() => expect(result.current.total).toBe(4));
    expect(result.current.groupNames).toEqual({});
    api.listAllPendingWitnessMinutes.mockRejectedValue(new Error('500'));
    rerender('b');
    await waitFor(() => expect(result.current).toMatchObject({minutes: [], total: 0, failed: true, loading: false}));
  });

  it('asks nothing while nobody is signed in', () => {
    renderHook(() => usePendingWitnessMinutes({enabled: false}));
    expect(api.listAllPendingWitnessMinutes).not.toHaveBeenCalled();
  });
});
