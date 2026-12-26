// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useUiStore} from '@/lib/store/uiStore';
import {useOpenGroup} from '../useOpenGroup';

const getGroup = vi.fn();
vi.mock('@/lib/api/groups', () => ({getGroup: (id: string) => getGroup(id)}));

const selected = () => {
  const {selectedGroupId, selectedGroupName} = useUiStore.getState();
  return {id: selectedGroupId, name: selectedGroupName};
};

beforeEach(() => {
  getGroup.mockReset();
  useUiStore.getState().setSelectedGroupId('');
});
afterEach(cleanup);

describe('useOpenGroup', () => {
  it('takes the name from the list of groups', () => {
    renderHook(() => useOpenGroup('a1', [{id: 'a1', name: 'Sportkör'}]));
    expect(selected()).toEqual({id: 'a1', name: 'Sportkör'});
    expect(getGroup).not.toHaveBeenCalled();
  });

  it('asks for the name when the list knows the group by another id', async () => {
    getGroup.mockResolvedValue({data: {name: 'Sportkör'}});
    renderHook(() => useOpenGroup('a2', [{id: 'a1', name: 'Sportkör'}]));
    await waitFor(() => expect(selected()).toEqual({id: 'a2', name: 'Sportkör'}));
    expect(getGroup).toHaveBeenCalledTimes(1);
  });

  it('does not show the name of the group left behind while the next one is unknown', () => {
    getGroup.mockReturnValue(new Promise(() => undefined));
    useUiStore.getState().setSelectedGroupId('a1', 'Sportkör');
    renderHook(() => useOpenGroup('b7', [{id: 'a1', name: 'Sportkör'}]));
    expect(selected()).toEqual({id: 'b7', name: ''});
  });

  it('stays without a name when the group cannot be read', async () => {
    getGroup.mockRejectedValue(new Error('403'));
    renderHook(() => useOpenGroup('c3', []));
    await waitFor(() => expect(getGroup).toHaveBeenCalled());
    expect(selected()).toEqual({id: 'c3', name: ''});
  });

  it('leaves the selected group alone outside the pages of a group', () => {
    useUiStore.getState().setSelectedGroupId('a1', 'Sportkör');
    renderHook(() => useOpenGroup('', []));
    expect(selected()).toEqual({id: 'a1', name: 'Sportkör'});
    expect(getGroup).not.toHaveBeenCalled();
  });
});
