// @vitest-environment jsdom
/** Copying from the entry menu to the reloaded list, with only the server replaced. */
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import toast, {Toaster} from 'react-hot-toast';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));
vi.mock('next/navigation', () => ({useRouter: () => ({push: vi.fn()}), usePathname: () => '/hu/files', useSearchParams: () => new URLSearchParams()}));

import FilesFeed from '../FilesFeed';

let responses = 0;
const listing = () => {
  responses += 1;
  const common = {scope: 'private', is_owner: true, can_share: true, is_starred: false};
  return {
    subfolders: ['Archív', 'Projekt'].map((name, index) => ({...common, id: `${name}-${responses}`, name, created_at: `2026-01-0${index + 1}T00:00:00Z`})),
    files: [{...common, id: `riport-${responses}`, original_name: 'riport.pdf', mime_type: 'application/pdf', size_bytes: 5, uploaded_at: '2026-01-03T00:00:00Z', folder_id: null}],
    subfolder_total: 2,
    file_total: 1
  };
};
/** Answers to the copy requests; the test decides when they come. */
let finishCopy: {resolve: (value: unknown) => void; reject: (error: unknown) => void};

const sent = (path: string) => client.post.mock.calls.filter(([url]) => url === path).map(([, body]) => body);

const openMenu = async (name: string) => {
  const entry = (await screen.findAllByText(name)).map((element) => element.closest<HTMLElement>('[data-entry-id]')).find(Boolean)!;
  fireEvent.contextMenu(entry);
  return within(await screen.findByRole('menu'));
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({matches: query.includes('min-width'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn()}));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  client.post.mockReset().mockImplementation((url: string) => {
    if (url === '/v1/folders/list') return Promise.resolve({data: listing()});
    if (url === '/v1/files/storage/usage') return Promise.resolve({data: {used_bytes: 1, limit_bytes: 10}});
    if (url.endsWith('/copy')) return new Promise((resolve, reject) => (finishCopy = {resolve, reject}));
    return Promise.resolve({data: {groups: []}});
  });
});
afterEach(() => {
  cleanup();
  toast.remove();
  vi.unstubAllGlobals();
});

const show = (folderId: string | null = null) =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <FilesFeed mode="private" basePath="/files" folderId={folderId} />
      <Toaster />
    </NextIntlClientProvider>
  );

it('makes a copy in the folder on screen, gives it a name of its own, then reloads list and storage', async () => {
  show('open-folder');
  fireEvent.click((await openMenu('riport.pdf')).getByText('Másolat készítése'));
  await screen.findByText('Másolás folyamatban…');
  expect(sent('/v1/files/copy')).toEqual([{file_id: expect.stringMatching(/^riport-/), target_folder_id: 'open-folder'}]);
  const lists = sent('/v1/folders/list').length;
  const usages = sent('/v1/files/storage/usage').length;

  await act(async () => finishCopy.resolve({data: {file_id: 'the copy'}}));
  await screen.findByText('A másolat elkészült.');
  expect(sent('/v1/files/rename')).toEqual([{file_id: 'the copy', name: 'riport (másolat).pdf'}]);
  expect(sent('/v1/folders/list').length).toBe(lists + 1);
  expect(sent('/v1/files/storage/usage').length).toBe(usages + 1);
});

it('copies a folder to the picked one, does not offer the folder itself, and says when the storage is full', async () => {
  show();
  fireEvent.click((await openMenu('Projekt')).getByText('Másolás'));
  const dialog = within(await screen.findByRole('dialog'));
  const target = await dialog.findByRole('button', {name: 'Archív'});
  expect(dialog.queryByRole('button', {name: 'Projekt'})).toBeNull();

  fireEvent.click(target);
  await waitFor(() => expect(dialog.getByRole<HTMLButtonElement>('button', {name: 'Másolás ide'}).disabled).toBe(false));
  fireEvent.click(dialog.getByRole('button', {name: 'Másolás ide'}));
  await waitFor(() => expect(sent('/v1/folders/copy')).toEqual([{folder_id: expect.stringMatching(/^Projekt-/), target_folder_id: expect.stringMatching(/^Archív-/)}]));

  await act(async () => finishCopy.reject({response: {status: 413, data: {detail: 'User storage limit reached.'}}}));
  await screen.findByText('Nincs elég szabad tárhely a másolathoz.');
  expect(sent('/v1/folders/copy')).toHaveLength(1);
});
