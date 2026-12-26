// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {usePermissionStore} from '@/lib/store/permissionStore';
import en from '@/messages/en.json';
import hu from '@/messages/hu.json';
import GroupRolePickerModal from '../GroupRolePickerModal';

vi.mock('@/lib/api/groups', () => ({
  getGroupRoles: async () => ({
    data: {
      group_roles: [
        {group_role_id: 'leader-id', group_role_name: 'Leader', group_role_description: 'Mindent kezelhet'},
        {group_role_id: 'editor-id', group_role_name: 'Szerkesztő'}
      ]
    }
  })
}));

const onSelect = vi.fn(async () => {});
const onClose = vi.fn();

const open = (currentRoleName: string | null, [locale, messages]: ['hu' | 'en', typeof hu] = ['hu', hu]) =>
  render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <GroupRolePickerModal open groupId="g1" memberName="Kovács Anna" currentRoleName={currentRoleName} onSelect={onSelect} onClose={onClose} />
    </NextIntlClientProvider>
  );

const checked = async () => (await screen.findAllByRole<HTMLInputElement>('radio')).filter((radio) => radio.checked).map((radio) => radio.labels?.[0].textContent);
const save = () => fireEvent.click(screen.getByRole('button', {name: hu.admin.set_role}));

beforeEach(() => {
  vi.clearAllMocks();
  usePermissionStore.setState({systemPermissions: {'group.admin.role.management': true}, isSystemPermissionsLoaded: true});
});
afterEach(cleanup);

it("opens with the member's role, whose id is another string in every response", async () => {
  open('Szerkesztő');
  expect(await checked()).toEqual(['Szerkesztő']);
});

it('opens with "no role" for a member who has none, and changes nothing when that is kept', async () => {
  open(null);
  expect(await checked()).toEqual(['Nincs szerepköre']);
  save();
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(onSelect).not.toHaveBeenCalled();
});

it('says it in English too', async () => {
  open(null, ['en', en as unknown as typeof hu]);
  expect(await checked()).toEqual(['No role']);
});

it('hands over the id of the chosen role, or null when the role is taken away', async () => {
  open('Leader');
  fireEvent.click(await screen.findByRole('radio', {name: 'Szerkesztő'}));
  save();
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith('editor-id'));
  cleanup();

  open('Leader');
  fireEvent.click(await screen.findByRole('radio', {name: 'Nincs szerepköre'}));
  save();
  await waitFor(() => expect(onSelect).toHaveBeenLastCalledWith(null));
});
