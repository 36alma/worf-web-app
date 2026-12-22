import {describe, expect, it} from 'vitest';
import en from '@/messages/en.json';
import hu from '@/messages/hu.json';
import {buildCrumbs} from '../breadcrumb';

const lookup = (messages: unknown) => (key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages) as string;

const crumbs = (path: string, names: {groupName?: string; pageTitle?: string} = {}) =>
  buildCrumbs(path, {groupName: '', pageTitle: '', t: lookup(hu), ...names});
const labels = (path: string, names?: {groupName?: string; pageTitle?: string}) => crumbs(path, names).map(({label}) => label);

describe('buildCrumbs', () => {
  it('adds nothing on the dashboard itself', () => {
    expect(crumbs('/hu/dashboard')).toEqual([]);
  });

  it('names the group and the open minutes instead of their ids', () => {
    expect(crumbs('/hu/groups/g%3D/minutes/m1', {groupName: 'Sportkör', pageTitle: 'Rendes ülés'})).toEqual([
      {label: 'Sportkör', href: '/hu/groups/g%3D'},
      {label: 'Jegyzőkönyvek', href: '/hu/groups/g%3D/minutes'},
      {label: 'Rendes ülés', href: '/hu/groups/g%3D/minutes/m1'}
    ]);
  });

  it('shows dots, never an id, until a name is known', () => {
    expect(labels('/hu/groups/g1')).toEqual(['Csoportok', '…']);
    expect(labels('/hu/groups/g1/polls/p1', {groupName: 'Sportkör'})).toEqual(['Sportkör', 'Szavazások', '…']);
  });

  it('leaves out the ids of folders and of groups under Admin', () => {
    expect(labels('/hu/files/folder/f1')).toEqual(['Fájlok']);
    expect(labels('/hu/groups/g1/files/folder/f1', {groupName: 'Sportkör'})).toEqual(['Sportkör', 'Fájlok']);
    expect(labels('/hu/admin/groups/g1/members')).toEqual(['Admin', 'Csoportok', 'Tagok']);
  });

  it('knows the subpages by their own names', () => {
    expect(labels('/hu/posts/p1/edit')).toEqual(['Posztok', 'Poszt részletei', 'Poszt szerkesztése']);
    expect(labels('/hu/groups/g1/minutes/new', {groupName: 'Sportkör'})).toEqual(['Sportkör', 'Jegyzőkönyvek', 'Új jegyzőkönyv']);
    expect(labels('/hu/admin/roles')).toEqual(['Admin', 'Role-ok']);
    expect(labels('/hu/profile/mcp-servers')).toEqual(['Profil', 'MCP szerverek']);
  });

  it('has every text in both languages', () => {
    const paths = ['tasks', 'minutes/new', 'minutes/import', 'minutes/trash', 'polls', 'calendar', 'posts/new', 'files/starred', 'files/shared', 'files/trash', 'members', 'roles', 'permissions'].map((p) => `/en/groups/g1/${p}`);
    const others = ['users', 'groups', 'roles', 'storage', 'oauth'].map((p) => `/en/admin/${p}`).concat(['notifications', 'mcp', 'mcp-servers'].map((p) => `/en/profile/${p}`), '/en/files/shared-with-me');
    for (const messages of [en, hu]) {
      for (const path of [...paths, ...others]) {
        const list = buildCrumbs(path, {groupName: 'A', pageTitle: 'B', t: lookup(messages)});
        expect(list.length, path).toBeGreaterThan(1);
        for (const {label} of list) expect(label, path).toEqual(expect.any(String));
      }
    }
  });
});
