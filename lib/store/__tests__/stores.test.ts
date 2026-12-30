// @vitest-environment jsdom
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {useAuthStore} from '../authStore';
import {usePermissionStore} from '../permissionStore';
import {useSearchStore} from '../searchStore';

describe('auth store', () => {
  it('knows the user from sign-in to sign-out', () => {
    expect(useAuthStore.getState()).toMatchObject({user: null, isAuthenticated: false, isLoading: true});
    useAuthStore.getState().setUser({id: 'u1'});
    expect(useAuthStore.getState()).toMatchObject({user: {id: 'u1'}, isAuthenticated: true, isLoading: false});
    useAuthStore.getState().setLoading(true);
    expect(useAuthStore.getState().isLoading).toBe(true);

    localStorage.setItem('worf_user_groups_cache', '[]');
    useAuthStore.getState().logout();
    expect(useAuthStore.getState()).toMatchObject({user: null, isAuthenticated: false, isLoading: false});
    // The next user of this browser must not see the groups of the last one.
    expect(localStorage.getItem('worf_user_groups_cache')).toBeNull();
  });
  it('can sign out where there is no browser', () => {
    vi.stubGlobal('window', undefined);
    useAuthStore.getState().logout();
    vi.unstubAllGlobals();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});

describe('permission store', () => {
  beforeEach(() => usePermissionStore.getState().clearPermissions());

  it('keeps the permissions of each group apart', () => {
    const {setGroupPermissions, setGroupPermissionsLoading, setGroupPermissionsError} = usePermissionStore.getState();
    setGroupPermissionsLoading('g1', true);
    setGroupPermissionsLoading('g2', true);
    setGroupPermissions('g1', {'group.task.read': true});
    setGroupPermissionsError('g2');
    expect(usePermissionStore.getState()).toMatchObject({
      groupPermissionsById: {g1: {'group.task.read': true}},
      groupPermissionsStatusById: {g1: 'loaded', g2: 'error'}
    });
  });

  it('does not forget an outcome when the loading ends', () => {
    const {setGroupPermissions, setGroupPermissionsLoading} = usePermissionStore.getState();
    setGroupPermissions('g1', {});
    setGroupPermissionsLoading('g1', false);
    setGroupPermissionsLoading('g2', false);
    expect(usePermissionStore.getState().groupPermissionsStatusById).toEqual({g1: 'loaded', g2: 'idle'});
  });

  it('forgets everything at once', () => {
    usePermissionStore.getState().setSystemPermissions({'role.get.all.role': true});
    expect(usePermissionStore.getState().isSystemPermissionsLoaded).toBe(true);
    usePermissionStore.getState().clearPermissions();
    expect(usePermissionStore.getState()).toMatchObject({
      systemPermissions: {},
      isSystemPermissionsLoaded: false,
      groupPermissionsById: {},
      groupPermissionsStatusById: {}
    });
  });
});

describe('search store', () => {
  it('starts a new session with every opening', () => {
    const source = {type: 'task', id: 't1', title: 'A'} as never;
    useSearchStore.getState().openSimilar(source);
    expect(useSearchStore.getState()).toMatchObject({isOpen: true, similarTo: source, session: 1});
    useSearchStore.getState().open();
    expect(useSearchStore.getState()).toMatchObject({isOpen: true, similarTo: null, session: 2});
    useSearchStore.getState().close();
    expect(useSearchStore.getState()).toMatchObject({isOpen: false, session: 2});
  });
});

describe('ui store', () => {
  const NAME = 'worf-ui-store';
  const DAY = 24 * 60 * 60 * 1000;
  /** The store as it is after the page has been loaded with `saved` in the browser. */
  const load = async (saved?: string) => {
    vi.resetModules();
    localStorage.clear();
    if (saved !== undefined) localStorage.setItem(NAME, saved);
    return (await import('../uiStore')).useUiStore;
  };
  const saved = (age: number) =>
    JSON.stringify({state: {selectedGroupId: 'g1', selectedGroupName: 'Csapat', _lastUpdated: Date.now() - age}, version: 0});

  it('opens and closes the sidebar', async () => {
    const store = await load();
    store.getState().toggleSidebar();
    expect(store.getState().mobileSidebarOpen).toBe(true);
    store.getState().setSidebarOpen(false);
    expect(store.getState().mobileSidebarOpen).toBe(false);
  });

  it('keeps the name of a group unless a new one comes with the id', async () => {
    const store = await load();
    store.getState().setSelectedGroupId('g1', 'Csapat');
    store.getState().setSelectedGroupId('g1');
    expect(store.getState().selectedGroupName).toBe('Csapat');
    store.getState().setSelectedGroupId('');
    expect(store.getState()).toMatchObject({selectedGroupId: '', selectedGroupName: ''});
  });

  it('saves the group, but not what only this page shows', async () => {
    const store = await load();
    store.getState().setPageTitle('Szavazás');
    store.getState().toggleSidebar();
    store.getState().setSelectedGroupId('g1', 'Csapat');
    const {state} = JSON.parse(localStorage.getItem(NAME) ?? '{}');
    expect(Object.keys(state).sort()).toEqual(['_lastUpdated', 'selectedGroupId', 'selectedGroupName']);
  });

  it('brings the group back within a day, and forgets it after that', async () => {
    expect((await load(saved(DAY - 60_000))).getState().selectedGroupId).toBe('g1');
    expect((await load(saved(DAY + 60_000))).getState().selectedGroupId).toBe('');
    expect(localStorage.getItem(NAME)).toBeNull();
  });

  it('starts empty when what is saved cannot be read', async () => {
    expect((await load('{oops')).getState().selectedGroupId).toBe('');
  });

  it('can be cleared', async () => {
    const store = await load(saved(0));
    store.persist.clearStorage();
    expect(localStorage.getItem(NAME)).toBeNull();
  });
});
