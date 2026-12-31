// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';

const listFolder = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/folders', () => ({listFolder}));

import MoveToFolderDialog from '../MoveToFolderDialog';

let responses = 0;
/** As the server does it: the same folder has another id in every response. */
const folder = (name: string, created_at: string) => ({id: `${name}-${++responses}`, name, created_at, scope: 'private' as const, is_owner: true, can_share: true, is_starred: false});

afterEach(cleanup);

it('leaves out the folder being copied, although its id has changed, and passes on the names in the target', async () => {
  const onSelect = vi.fn(async () => {});
  listFolder.mockImplementation(async () => ({
    data: {
      subfolders: [folder('Projekt', '2026-01-01T00:00:00Z'), folder('Projekt', '2026-02-02T00:00:00Z'), folder('Archív', '2026-01-01T00:00:00Z')],
      files: [{original_name: 'riport.pdf'}]
    }
  }));

  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <MoveToFolderDialog open title="Másolás" scope="private" confirmLabel="Másolás ide" excludedFolders={[folder('Projekt', '2026-01-01T00:00:00Z')]} onSelect={onSelect} onClose={() => {}} />
    </NextIntlClientProvider>
  );

  const confirm = screen.getByRole<HTMLButtonElement>('button', {name: 'Másolás ide'});
  expect(confirm.disabled).toBe(true);
  await screen.findByRole('button', {name: 'Archív'});
  expect(screen.getAllByRole('button', {name: 'Projekt'})).toHaveLength(1);

  fireEvent.click(confirm);
  await waitFor(() => expect(onSelect).toHaveBeenCalledExactlyOnceWith(null, ['Projekt', 'Projekt', 'Archív', 'riport.pdf']));
});
