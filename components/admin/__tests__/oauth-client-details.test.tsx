// @vitest-environment jsdom
/** The details window has to show everything the server sent about the client, also what this app does not know yet. */
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';
import AdminOAuthClientsManager from '../AdminOAuthClientsManager';

const {details, columns} = messages.admin.oauth;

const issuedAt = 1767225600;

vi.mock('@/lib/api/oauth-admin', () => ({
  listOAuthClients: async () => ({
    items: [
      {
        client_id: 'client-1',
        name: 'Teszt kliens',
        client_type: 'public',
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        scopes: [],
        redirect_uris: ['https://app.example/callback', 'http://localhost:3000/callback'],
        revoked: false,
        is_dynamically_registered: true,
        created_at: null,
        client_id_issued_at: 1767225600,
        software_id: 'soft-1',
        jwks: {keys: [{kid: 'key-1'}]}
      }
    ],
    total: 1,
    offset: 0,
    limit: 50
  })
}));

vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

// A phone: there the menu is a sheet of plain buttons, which jsdom can click.
vi.stubGlobal('matchMedia', () => ({matches: false, addEventListener() {}, removeEventListener() {}}));

afterEach(cleanup);

const openDetails = async () => {
  render(
    <NextIntlClientProvider locale="hu" messages={messages}>
      <AdminOAuthClientsManager />
    </NextIntlClientProvider>
  );
  fireEvent.click((await screen.findAllByRole('button', {name: columns.actions}))[0]);
  fireEvent.click(await screen.findByRole('button', {name: details.open}));
  return within(await screen.findByRole('dialog', {name: details.title}));
};

/** The value next to a parameter's own name. */
const valueOf = (dialog: ReturnType<typeof within>, parameter: string) =>
  dialog.getByText(parameter).closest('div')?.querySelector('dd')?.textContent;

it('shows every parameter of the client', async () => {
  const dialog = await openDetails();

  expect(valueOf(dialog, 'name')).toBe('Teszt kliens');
  expect(valueOf(dialog, 'client_id')).toBe('client-1');
  expect(valueOf(dialog, 'client_type')).toBe('public');
  expect(valueOf(dialog, 'token_endpoint_auth_method')).toBe('none');
  expect(valueOf(dialog, 'revoked')).toBe(columns.status_active);
  expect(valueOf(dialog, 'is_dynamically_registered')).toBe(columns.origin_dcr);
  expect(valueOf(dialog, 'client_id_issued_at')).toBe(new Date(issuedAt * 1000).toLocaleString());
  dialog.getByText('authorization_code');
  dialog.getByText('refresh_token');
  dialog.getByText('https://app.example/callback');
  dialog.getByText('http://localhost:3000/callback');
});

it('marks the parameters that have no value', async () => {
  const dialog = await openDetails();

  expect(valueOf(dialog, 'scopes')).toBe('—');
  expect(valueOf(dialog, 'created_at')).toBe('—');
});

it('also shows the parameters it does not know', async () => {
  const dialog = await openDetails();

  expect(valueOf(dialog, 'software_id')).toBe('soft-1');
  expect(valueOf(dialog, 'jwks')).toContain('"kid": "key-1"');
});
