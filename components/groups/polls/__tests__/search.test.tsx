// @vitest-environment jsdom
/** The poll list search covers every page (not only the loaded one), ignores accents/case and has a "no results" state. */
import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/hu.json';
import PollsListClient from '../PollsListClient';

const listPolls = vi.fn();
vi.mock('@/lib/api/polls', () => ({listPolls: (...args: unknown[]) => listPolls(...args)}));
vi.mock('next/navigation', () => ({useRouter: () => ({push: vi.fn()})}));
vi.mock('../PollFormModal', () => ({default: () => null}));
vi.mock('next/link', () => ({default: ({children, href}: {children: React.ReactNode; href: string}) => <a href={href}>{children}</a>}));

const poll = (n: number, question: string) => ({
  id: `p${n}`, group_id: 'g', question, status: 'ACTIVE', allow_multiple: false, is_anonymous: false,
  created_at: '2026-01-01T00:00:00Z', option_count: 2
});

afterEach(() => {
  cleanup();
  listPolls.mockReset();
});

const setup = () =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages}>
      <PollsListClient groupId="g" permissions={{create: false}} />
    </NextIntlClientProvider>
  );

describe('PollsListClient search', () => {
  it('a teljes listában keres: a második oldali találatot is megtalálja ékezet nélkül', async () => {
    const firstPage = Array.from({length: 50}, (_, i) => poll(i, `Szavazás ${i}`));
    listPolls.mockImplementation(async ({offset}: {offset: number}) => ({
      data: offset === 0 ? firstPage : [poll(99, 'Jegyzőkönyv elfogadása')]
    }));

    setup();
    await screen.findByText('Szavazás 0');
    fireEvent.change(screen.getByLabelText('Keresés…'), {target: {value: 'jegyzokonyv'}});

    await screen.findByText('Jegyzőkönyv elfogadása');
    expect(listPolls).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Szavazás 0')).toBeNull();
  });

  it('találat nélkül „nincs találat” állapotot mutat', async () => {
    listPolls.mockResolvedValue({data: [poll(1, 'Éves terv')]});
    setup();
    await screen.findByText('Éves terv');
    fireEvent.change(screen.getByLabelText('Keresés…'), {target: {value: 'zzz'}});
    await waitFor(() => expect(screen.getByText(/Nincs találat a\(z\) „zzz” keresésre/)).toBeTruthy());
  });
});
