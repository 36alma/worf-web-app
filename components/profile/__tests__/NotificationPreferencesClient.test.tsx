// @vitest-environment jsdom
/** The switches turn at once. The saving behind them may turn back a change that failed, but never another one. */
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {PreferenceChange, PreferenceOptOut, PreferencesResponse} from '@/lib/types/notifications';
import messages from '@/messages/hu.json';
import NotificationPreferencesClient from '../NotificationPreferencesClient';

const api = vi.hoisted(() => ({
  getNotificationPreferences: vi.fn(),
  setNotificationPreferences: vi.fn(),
  resetNotificationPreferences: vi.fn()
}));
vi.mock('@/lib/api/notifications', () => api);
vi.mock('@/hooks/useUserGroups', () => ({useUserGroups: () => ({groups: []})}));

/** What the server knows: it changes when a request arrives, even if the answer takes long. */
let optOuts: PreferenceOptOut[];
/** The requests that are still waiting for their answer. */
let waiting: {answer: () => void; fail: () => void}[];

const settings = (): PreferencesResponse => ({
  types: [{notification_type: 'TASK_ASSIGNED', category: 'TASK', label: 'Új feladat', channels: ['MAIL', 'PUSH'], configurable: true}],
  opt_outs: optOuts
});

beforeEach(async () => {
  vi.clearAllMocks();
  optOuts = [];
  waiting = [];
  api.getNotificationPreferences.mockResolvedValue({data: settings()});
  api.setNotificationPreferences.mockImplementation(({changes}: {changes: PreferenceChange[]}) => {
    const before = optOuts;
    for (const {notification_type, channel, enabled} of changes) {
      const others = optOuts.filter((optOut) => optOut.channel !== channel);
      optOuts = enabled ? others : [...others, {notification_type, channel, group_id: null, group_name: null}];
    }
    const data = settings();
    return new Promise((resolve, reject) => {
      waiting.push({
        answer: () => resolve({data}),
        fail: () => {
          optOuts = before;
          reject(new Error('500'));
        }
      });
    });
  });
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <NotificationPreferencesClient />
    </NextIntlClientProvider>
  );
  await screen.findByRole('switch', {name: 'E-mail'});
});

afterEach(cleanup);

const flip = (name: string) => fireEvent.click(screen.getByRole('switch', {name}));
const isOn = (name: string) => screen.getByRole('switch', {name}).getAttribute('aria-checked') === 'true';

it('turns a switch at once and leaves it so when it is saved', async () => {
  flip('E-mail');
  await act(async () => {});
  expect(isOn('E-mail')).toBe(false);
  expect(waiting).toHaveLength(1);

  await act(async () => waiting[0].answer());
  expect([isOn('E-mail'), isOn('Push')]).toEqual([false, true]);
});

it('turns the switch back when the change could not be saved', async () => {
  flip('E-mail');
  await act(async () => {});
  expect(isOn('E-mail')).toBe(false);

  await act(async () => waiting[0].fail());
  expect(isOn('E-mail')).toBe(true);
});

it('keeps two quick changes, whichever answer would come first', async () => {
  flip('E-mail');
  flip('Push');
  await act(async () => {});
  expect([isOn('E-mail'), isOn('Push')]).toEqual([false, false]);

  while (waiting.length > 0) {
    const last = waiting.pop();
    await act(async () => last?.answer());
  }
  expect(api.setNotificationPreferences).toHaveBeenCalledTimes(2);
  expect([isOn('E-mail'), isOn('Push')]).toEqual([false, false]);
});
