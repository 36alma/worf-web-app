// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {notifyGroupsChanged} from '@/hooks/useUserGroups';
import {usePermissionStore} from '@/lib/store/permissionStore';
import hu from '@/messages/hu.json';
import GroupsOverview from '../GroupsOverview';

const api = vi.hoisted(() => ({
  getUserGroups: vi.fn(),
  getGroup: vi.fn(),
  getGroupMembers: vi.fn(),
  createGroup: vi.fn(),
  modifyGroupBase: vi.fn()
}));
vi.mock('@/lib/api/groups', () => api);

const answerGroups = (...rows: object[]) => ({data: {data: {group_users: rows}}});
const member = (id: string, full_name: string) => ({user_id: id, full_name, email: `${id}@example.com`});

const show = () =>
  render(
    <NextIntlClientProvider locale="hu" messages={hu}>
      <GroupsOverview />
    </NextIntlClientProvider>
  );

beforeEach(() => {
  vi.resetAllMocks();
  // jsdom has no layout, so nothing to scroll.
  Element.prototype.scrollIntoView = () => {};
  notifyGroupsChanged();
  api.getGroup.mockResolvedValue({data: {data: {description: ''}}});
  api.getGroupMembers.mockResolvedValue({data: {users: []}});
  usePermissionStore.setState({systemPermissions: {}, isSystemPermissionsLoaded: true});
});
afterEach(cleanup);

it('shows each group with its description and members, and links to its page', async () => {
  api.getUserGroups.mockResolvedValue(answerGroups({group_id: 'a+1=', group_name: 'Diákönkormányzat'}));
  api.getGroup.mockResolvedValue({data: {data: {description: 'Iskolai rendezvények'}}});
  api.getGroupMembers.mockResolvedValue({data: {users: [member('u1', 'Kovács Anna'), member('u2', 'Nagy Béla')]}});
  show();

  const card = await screen.findByRole('link', {name: /Diákönkormányzat/});
  expect(card.getAttribute('href')).toBe('/hu/groups/a%2B1%3D');
  await within(card).findByText('Iskolai rendezvények');
  await within(card).findByText('2 tag');
});

it('keeps the card when the description and the members cannot be loaded', async () => {
  api.getUserGroups.mockResolvedValue(answerGroups({group_id: 'g1', group_name: 'Sportkör'}));
  api.getGroup.mockRejectedValue(new Error('429'));
  api.getGroupMembers.mockRejectedValue(new Error('403'));
  show();

  const card = await screen.findByRole('link', {name: /Sportkör/});
  await waitFor(() => expect(api.getGroupMembers).toHaveBeenCalled());
  expect(within(card).queryByText(/tag$/)).toBeNull();
});

it('asks for few descriptions, and for none that the list already had', async () => {
  const many = Array.from({length: 12}, (_, index) => ({group_id: `g${index}`, group_name: `Csoport ${index}`}));
  api.getUserGroups.mockResolvedValue(answerGroups({group_id: 'known', group_name: 'Ismert', description: 'Már megvan'}, ...many));
  show();

  await screen.findByText('Már megvan');
  await waitFor(() => expect(api.getGroupMembers).toHaveBeenCalledTimes(13));
  expect(screen.getAllByRole('link')).toHaveLength(13);
  expect(api.getGroup.mock.calls.map(([id]) => id)).toEqual(['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6']);
});

it('says so when the user has no group', async () => {
  api.getUserGroups.mockResolvedValue(answerGroups());
  show();
  await screen.findByText(hu.groups.empty);
});

it('offers another try when the list cannot be loaded', async () => {
  api.getUserGroups.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce(answerGroups({group_id: 'g1', group_name: 'Sportkör'}));
  show();

  await screen.findByText(hu.groups.load_error);
  fireEvent.click(screen.getByRole('button', {name: hu.groups.retry}));
  await screen.findByRole('link', {name: /Sportkör/});
});

it('has no create button without the permission', async () => {
  api.getUserGroups.mockResolvedValue(answerGroups());
  show();
  await screen.findByText(hu.groups.empty);
  expect(screen.queryByRole('button', {name: hu.admin.create_group})).toBeNull();
});

it('creates a group and shows it in the list', async () => {
  usePermissionStore.setState({systemPermissions: {'group.create': true}});
  api.getUserGroups.mockResolvedValueOnce(answerGroups()).mockResolvedValue(answerGroups({group_id: 'g1', group_name: 'Új kör'}));
  api.createGroup.mockResolvedValue({data: {}});
  show();
  await screen.findByText(hu.groups.empty);

  fireEvent.click(screen.getByRole('button', {name: hu.admin.create_group}));
  fireEvent.change(await screen.findByLabelText(hu.admin.columns.group_name), {target: {value: 'Új kör'}});
  fireEvent.click(screen.getByRole('button', {name: hu.admin.save}));

  await waitFor(() => expect(api.createGroup).toHaveBeenCalledWith({name: 'Új kör', description: undefined}));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await screen.findByRole('link', {name: /Új kör/});
});
