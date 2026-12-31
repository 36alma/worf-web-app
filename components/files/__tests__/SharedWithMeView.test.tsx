// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
const push = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({default: client}));
vi.mock('next/navigation', () => ({useRouter: () => ({push})}));

import SharedWithMeView from '../SharedWithMeView';

const folder = (id: string, name: string, can_share: boolean) => ({id, name, scope: 'private', created_at: `2026-12-31T10:00:00${id}`, is_owner: false, can_share, is_starred: false});
const file = (id: string, original_name: string, can_share: boolean) => ({
  id, original_name, mime_type: 'text/plain', size_bytes: 1, uploaded_at: `2026-12-31T11:00:00${id}`, folder_id: null, can_share,
  owner: {user_id: 'u', username: 'anna'}, latest_shared_at: '2026-12-31T11:00:00',
  // The opposite of the entry's own: only that one counts.
  sources: [{type: 'user', group_id: null, group_name: null, shared_by: null, shared_at: '2026-12-31T11:00:00', expiration_date: null, can_view: true, can_download: true, can_edit: false, can_delete: false, can_share: !can_share}]
});
const answers: Record<string, unknown> = {
  '/v1/files/shared-with-me/list': {files: [], folders: [folder('a/b=', 'Tervek', true), folder('c', 'Zárt', false)]},
  '/v1/files/shared-with-me/files': {files: [file('f', 'szabad.txt', true), file('g', 'tiltott.txt', false)], total: 2, facets: {groups: [], shared_by: [], sources: []}},
  '/v1/files/metadata': {file_id: 'f', original_name: 'szabad.txt', mime_type: 'text/plain', size_bytes: 1, uploaded_at: '2026-12-31T11:00:00', scope: 'private', is_owner: false, can_share: true, folder_id: null, is_starred: false}
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn()}));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  client.post.mockReset().mockImplementation(async (url: string) => ({data: answers[url] ?? {groups: [], users: []}}));
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <SharedWithMeView />
    </NextIntlClientProvider>
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const openMenu = async (name: string) => {
  fireEvent.contextMenu((await screen.findByText(name)).closest('[data-entry-id]')!);
  return within(await screen.findByRole('menu'));
};
const asked = () => client.post.mock.calls.map(([url]) => url);

it('opens the contents of a folder shared with me', async () => {
  fireEvent.click(await screen.findByText('Tervek'));
  expect(push).toHaveBeenCalledWith('/hu/files/folder/a%2Fb%3D');
});

it.each([
  ['szabad.txt', '/v1/files/share/group/targets'],
  ['Tervek', '/v1/folders/share/group/targets']
])('shares %s, which I may share without owning it', async (name, endpoint) => {
  fireEvent.click((await openMenu(name)).getByText('Megosztás'));
  await screen.findByText('Nincs olyan csoport, amellyel megoszthatod.');
  expect(asked()).toContain(endpoint);
});

it.each(['tiltott.txt', 'Zárt'])('does not offer to share %s', async (name) => {
  expect((await openMenu(name)).queryByText('Megosztás')).toBeNull();
});

it('has a share button in the details, but none to rename or delete', async () => {
  fireEvent.click(await screen.findByText('szabad.txt'));
  await waitFor(() => screen.getByRole('button', {name: 'Megosztás'}));
  expect(screen.queryByRole('button', {name: messages.files.detail.delete})).toBeNull();
  expect(screen.queryByRole('button', {name: messages.files.table.rename})).toBeNull();
});
