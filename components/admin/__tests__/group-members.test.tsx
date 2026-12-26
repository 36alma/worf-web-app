// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {usePermissionStore} from '@/lib/store/permissionStore';
import messages from '@/messages/hu.json';
import UserGroupRolesAssignment from '../UserGroupRolesAssignment';

const api = vi.hoisted(() => ({removeUserFromGroup: vi.fn(async () => ({})), getAdminUserProfile: vi.fn()}));

vi.mock('@/lib/api/groups', () => ({
  addUserToGroup: vi.fn(),
  removeUserFromGroup: api.removeUserFromGroup,
  setGroupMemberRole: vi.fn(),
  getGroupRoles: vi.fn()
}));
vi.mock('@/lib/api/admin', () => ({
  getAdminUserProfile: api.getAdminUserProfile,
  getAdminUsersNotInGroup: vi.fn(),
  getAdminGroupMembers: async () => ({
    data: {
      users: [
        {user_id: 'u1', full_name: 'Kovács Anna', email: 'anna@example.com', group_role_id: 'r1', group_role_name: 'Leader'},
        {user_id: 'u2', full_name: 'Tóth Bence', email: 'bence@example.com', group_role_id: null, group_role_name: null}
      ]
    }
  })
}));

vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

const show = () =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages}>
      <UserGroupRolesAssignment groupId="g1" />
    </NextIntlClientProvider>
  );
/** Each action is there twice: in the table, and on the card that narrow screens show instead. */
const click = async (name: string, person: number) => fireEvent.click((await screen.findAllByRole('button', {name}))[person]);
const details = () =>
  Object.fromEntries([...screen.getByRole('dialog').querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling?.textContent]));

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminUserProfile.mockImplementation(async () => ({username: 'kovacs.anna'}));
  usePermissionStore.setState({
    systemPermissions: {'group.admin.role.management': true, 'group.delete.remove.userfromgroup': true},
    isSystemPermissionsLoaded: true
  });
});
afterEach(cleanup);

it('names every piece of data about a user, and offers nothing to type into', async () => {
  show();
  await click('Adatok', 0);
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.queryAllByRole('textbox')).toEqual([]);
  await waitFor(() =>
    expect(details()).toEqual({'Teljes név': 'Kovács Anna', 'E-mail': 'anna@example.com', Felhasználónév: 'kovacs.anna', Szerepkör: 'Leader'})
  );
});

it('says in words that a member has no role', async () => {
  show();
  await click('Adatok', 1);
  await screen.findByRole('dialog');
  expect(details().Szerepkör).toBe('Nincs szerepköre');
});

it('does not mix up two users when the answer about the first one is late', async () => {
  let answer = (_: object) => {};
  api.getAdminUserProfile.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  show();
  await click('Adatok', 0);
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Bezárás'}));
  await click('Adatok', 1);
  await waitFor(() => expect(details()['E-mail']).toBe('bence@example.com'));
  answer({full_name: 'Kovács Anna', email: 'anna@example.com', username: 'anna'});
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(details()).toMatchObject({'Teljes név': 'Tóth Bence', 'E-mail': 'bence@example.com'});
});

it('removes a member only after a confirmation', async () => {
  show();
  await click(messages.admin.remove_member, 0);
  const dialog = within(await screen.findByRole('alertdialog'));
  expect(api.removeUserFromGroup).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button', {name: messages.group_detail.members.remove_confirm_button}));
  await waitFor(() => expect(api.removeUserFromGroup).toHaveBeenCalledWith('g1', 'u1'));
});
