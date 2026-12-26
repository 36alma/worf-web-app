// @vitest-environment jsdom
/** The edit window has to open with what the user has now: a save writes back everything that is in it. */
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';
import AdminUsersManager from '../AdminUsersManager';

const api = vi.hoisted(() => ({updateAdminUserProfile: vi.fn(async () => ({}))}));

vi.mock('@/lib/api/admin', () => ({
  ...api,
  getAdminUsers: async () => [{user_id: 'u1', username: 'anna', email: 'anna@example.com', full_name: 'Kiss Anna', is_active: true}],
  getAllSystemRoles: async () => ({data: {roles: [{role_id: 'r1', name: 'Tag'}, {role_id: 'r2', name: 'Titkár'}]}}),
  // Already without the `message` wrapper around it; the role's id is another string than in the list of roles.
  getAdminUserProfile: async () => ({
    username: 'anna',
    email: 'anna@example.com',
    full_name: 'Kiss Anna',
    role_name: 'Titkár',
    role_id: 'r2-encrypted-again',
    is_active: true,
    email_verified: true,
    is_2fa_enable: true
  })
}));

vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

afterEach(cleanup);

it('opens with the current role and two-factor setting, and keeps them on save', async () => {
  render(
    <NextIntlClientProvider locale="hu" messages={messages}>
      <AdminUsersManager />
    </NextIntlClientProvider>
  );

  fireEvent.click((await screen.findAllByRole('button', {name: messages.admin.edit}))[0]);
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByRole<HTMLSelectElement>('combobox').selectedOptions[0].text).toBe('Titkár');
  expect(dialog.getAllByRole<HTMLOptionElement>('option').map((option) => option.text)).toEqual(['Nincs szerepköre', 'Tag', 'Titkár']);

  fireEvent.click(dialog.getByRole('button', {name: messages.admin.save}));
  await waitFor(() => expect(api.updateAdminUserProfile).toHaveBeenCalled());
  expect(api.updateAdminUserProfile).toHaveBeenCalledWith(
    expect.objectContaining({role_id: 'r2', email_verified: true, is_2fa_enable: true})
  );
});
