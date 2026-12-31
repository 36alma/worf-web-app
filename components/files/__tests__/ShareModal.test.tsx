// @vitest-environment jsdom
/** The share window of a file or a folder, with only the server replaced. */
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import toast, {Toaster} from 'react-hot-toast';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import ShareModal from '../ShareModal';

const flags = (...granted: string[]) => Object.fromEntries(['can_view', 'can_download', 'can_edit', 'can_delete', 'can_share'].map((flag) => [flag, granted.includes(flag)]));

let responses = 0;
/** What the server answers; a test can put an error in place of an answer. */
let answers: Record<string, () => unknown>;
const refuse = (status: number, extra = {}) => () => {
  throw {response: {status, data: {detail: 'x'}}, ...extra};
};
const sent = (path: string) => client.post.mock.calls.filter(([url]) => url === path).map(([, body]) => body);

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn()}));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  answers = {
    // As the server does it: the same user has another id in every response.
    '/v1/files/share/user/targets': () => {
      responses += 1;
      return {
        users: [
          {user_id: `anna-${responses}`, username: 'anna', full_name: null, already_shared: true, ...flags('can_view'), groups: []},
          {user_id: `kpeter-${responses}`, username: 'kpeter', full_name: 'Kiss Péter', already_shared: false, ...flags('can_view', 'can_edit'), groups: []}
        ]
      };
    },
    '/v1/files/share/group/targets': () => ({groups: []}),
    '/v1/files/share/user/list': () => ({users: [{user_id: 'anna', user_name: 'anna'}]}),
    '/v1/files/share/group/list': () => ({groups: []}),
    '/v1/files/share/user': () => ({}),
    '/v1/files/share/user/revoke': () => ({})
  };
  client.get.mockReset();
  client.post.mockReset().mockImplementation(async (url: string) => ({data: answers[url]()}));
});
afterEach(() => {
  cleanup();
  toast.remove();
  vi.unstubAllGlobals();
});

const show = (kind: 'file' | 'folder' = 'file') =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <ShareModal open kind={kind} entityId="f" isOwner={false} onClose={() => {}} />
      <Toaster />
    </NextIntlClientProvider>
  );
const picker = () => screen.findByLabelText<HTMLSelectElement>('Emberek', {selector: 'select'});
const pick = async (name: string) => {
  const option = await screen.findByRole<HTMLOptionElement>('option', {name});
  fireEvent.change(await picker(), {target: {value: option.value}});
};
const shareButton = () => screen.getByRole<HTMLButtonElement>('button', {name: 'Megosztás'});
const flag = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', {name});

it('marks who already has a share, and offers only the rights the server lets the caller grant', async () => {
  show();
  await screen.findByRole('option', {name: 'anna – már megosztva'});
  expect(shareButton().disabled).toBe(true);

  await pick('Kiss Péter (kpeter)');
  expect(['Megtekintés', 'Letöltés', 'Szerkesztés', 'Törlés', 'Megosztás'].map((name) => flag(name).disabled)).toEqual([false, true, false, true, true]);
  expect(flag('Letöltés').checked).toBe(false);
  fireEvent.click(flag('Szerkesztés'));
  await act(async () => fireEvent.click(shareButton()));

  expect(sent('/v1/files/share/user')).toEqual([{file_id: 'f', target_user_id: expect.stringMatching(/^kpeter-/), ...flags('can_view', 'can_edit')}]);
  await waitFor(() => expect(sent('/v1/files/share/user/targets')).toHaveLength(2));
  expect((await picker()).value).toBe('');
});

it('does not share with none of the rights', async () => {
  show();
  await pick('Kiss Péter (kpeter)');
  fireEvent.click(flag('Megtekintés'));
  expect(shareButton().disabled).toBe(true);
});

it('keeps the choice when the list comes again with other ids, and sends the newest id', async () => {
  show();
  await pick('Kiss Péter (kpeter)');
  fireEvent.click(flag('Szerkesztés'));
  await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Visszavonás'})));
  await waitFor(() => expect(sent('/v1/files/share/user/targets')).toHaveLength(2));
  expect(flag('Szerkesztés').checked).toBe(true);

  await act(async () => fireEvent.click(shareButton()));
  expect(sent('/v1/files/share/user')).toEqual([expect.objectContaining({target_user_id: `kpeter-${responses - 1}`, can_edit: true})]);
});

it('asks for the lists again after a refused share', async () => {
  answers['/v1/files/share/user'] = refuse(422);
  show();
  await pick('Kiss Péter (kpeter)');
  await act(async () => fireEvent.click(shareButton()));
  await screen.findByText(messages.files.errors.api['422']);
  await waitFor(() => expect(sent('/v1/files/share/user/targets')).toHaveLength(2));
  expect((await picker()).value).toBe('kpeter');
});

it('offers to revoke, not to share again, for who already has a share', async () => {
  answers['/v1/files/share/user/list'] = () => ({users: []});
  show();
  await pick('anna – már megosztva');
  expect(screen.queryByRole('button', {name: 'Megosztás'})).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Visszavonás'})));
  expect(sent('/v1/files/share/user/revoke')).toEqual([{file_id: 'f', target_user_id: expect.stringMatching(/^anna-/)}]);
  await waitFor(() => expect(sent('/v1/files/share/user/targets')).toHaveLength(2));
});

it('sends an expiration with its time zone offset', async () => {
  show();
  await pick('Kiss Péter (kpeter)');
  fireEvent.change(screen.getByLabelText('Lejárat (opcionális)'), {target: {value: '2027-03-01T12:00'}});
  await act(async () => fireEvent.click(shareButton()));
  expect(sent('/v1/files/share/user')[0].expiration_date).toMatch(/^2027-03-01T12:00:00[+-]\d\d:\d\d$/);
});

it('says so when there is no group, or no one in the groups, to share with', async () => {
  answers['/v1/files/share/user/targets'] = () => ({users: []});
  show();
  await screen.findByText('Nincs olyan csoport, amellyel megoszthatod.');
  cleanup();

  answers['/v1/files/share/group/targets'] = () => ({groups: [{group_id: 'g', group_name: 'Marketing', already_shared: false, ...flags('can_view')}]});
  show();
  await screen.findByText('Nincs olyan felhasználó, akivel megoszthatod.');
});

it('still shares when only the list of the shares fails', async () => {
  answers['/v1/files/share/user/list'] = refuse(429);
  show();
  await screen.findByRole('option', {name: 'Kiss Péter (kpeter)'});
  screen.getByText('Nem sikerült betölteni a megosztásokat.');
});

it('shares a folder through the folder endpoints, with all six flags', async () => {
  answers = {
    '/v1/folders/share/user/targets': () => ({
      users: [{user_id: 'k', username: 'kpeter', full_name: null, already_shared: false, ...flags('can_view', 'can_download'), can_upload: true, groups: []}]
    }),
    '/v1/folders/share/group/targets': () => ({groups: []}),
    '/v1/folders/share/user/list': () => ({users: []}),
    '/v1/folders/share/group/list': () => ({groups: []}),
    '/v1/folders/share/user': () => ({})
  };
  show('folder');
  await pick('kpeter');
  expect(flag('Szerkesztés').disabled).toBe(true);
  expect(flag('Feltöltés').checked).toBe(false);
  fireEvent.click(flag('Feltöltés'));
  await act(async () => fireEvent.click(shareButton()));
  expect(sent('/v1/folders/share/user')).toEqual([{folder_id: 'f', target_user_id: 'k', ...flags('can_view', 'can_download'), can_upload: true}]);
  expect(client.post.mock.calls.every(([url]) => url.startsWith('/v1/folders/'))).toBe(true);
  expect(client.get).not.toHaveBeenCalled();
});

it('says so when the caller may not share the folder', async () => {
  answers = Object.fromEntries(['user/targets', 'group/targets', 'user/list', 'group/list'].map((path) => [`/v1/folders/share/${path}`, refuse(403)]));
  show('folder');
  await screen.findByText('Ezt a mappát nem oszthatod meg.');
});

it('says so when the caller may not share the file', async () => {
  answers['/v1/files/share/user/targets'] = refuse(403);
  show();
  await screen.findByText('Ezt a fájlt nem oszthatod meg.');
  expect(screen.queryByRole('tab')).toBeNull();
});

it.each([
  ['a server error', refuse(500)],
  ['a token without the scope', refuse(403, {isInsufficientScope: true})]
])('offers to try again after %s', async (_, failure) => {
  const working = answers['/v1/files/share/user/targets'];
  answers['/v1/files/share/user/targets'] = failure;
  show();
  await screen.findByText('Nem sikerült betölteni a megosztásokat.');
  answers['/v1/files/share/user/targets'] = working;
  fireEvent.click(screen.getByRole('button', {name: 'Újra'}));
  await screen.findByRole('option', {name: 'Kiss Péter (kpeter)'});
});
