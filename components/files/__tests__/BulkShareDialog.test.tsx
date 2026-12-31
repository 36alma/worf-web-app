// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import BulkShareDialog from '../BulkShareDialog';

const NONE = {can_view: false, can_download: false, can_edit: false, can_delete: false, can_share: false};
const group = (group_id: string, group_name: string, rights = {}) => ({group_id, group_name, already_shared: false, ...NONE, can_view: true, can_download: true, ...rights});
let targets: Record<string, unknown[]>;

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn()}));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  client.post.mockReset().mockImplementation(async (url: string, body: {file_id: string}) => ({
    data: url === '/v1/files/share/group/targets' ? {groups: targets[body.file_id]} : {succeeded: ['a', 'b'], failed: []}
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = () =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <BulkShareDialog open fileIds={['a', 'b']} onClose={() => {}} />
    </NextIntlClientProvider>
  );

it('offers only the groups that all the files can be shared with, and only what can be granted for all of them', async () => {
  targets = {a: [group('m1', 'Marketing'), group('s1', 'Sales')], b: [group('m2', 'Marketing', {can_download: false})]};
  show();
  await screen.findByRole('option', {name: 'Marketing'});
  expect(screen.queryByRole('option', {name: 'Sales'})).toBeNull();

  fireEvent.change(screen.getByRole('combobox'), {target: {value: 'm1'}});
  await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Megosztás'})));
  expect(client.post).toHaveBeenLastCalledWith('/v1/files/share/group/bulk', {file_ids: ['a', 'b'], group_id: 'm1', ...NONE, can_view: true});
});

it.each([
  ['the first', {a: [group('m1', 'Marketing'), group('m2', 'Marketing'), group('s1', 'Sales')], b: [group('m3', 'Marketing'), group('s2', 'Sales')]}],
  ['another', {a: [group('m1', 'Marketing'), group('s1', 'Sales')], b: [group('m2', 'Marketing', {can_download: false}), group('m3', 'Marketing'), group('s2', 'Sales')]}]
])('does not offer a group whose name occurs twice in %s answer', async (_which, answers) => {
  targets = answers;
  show();
  await screen.findByRole('option', {name: 'Sales'});
  expect(screen.queryByRole('option', {name: 'Marketing'})).toBeNull();
});

it('says so when there is no such group', async () => {
  targets = {a: [group('m1', 'Marketing')], b: []};
  show();
  await screen.findByText('Nincs olyan csoport, amellyel az összes kijelölt fájlt megoszthatod.');
});
