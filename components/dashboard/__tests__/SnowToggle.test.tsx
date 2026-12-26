// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import toast, {Toaster} from 'react-hot-toast';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';
import SnowToggle from '../SnowToggle';

// The real one draws on a canvas, which jsdom does not have.
vi.mock('snowfall-dom/react', () => ({Snowfall: () => <div data-testid="snowfall" />}));

const HINT = messages.dashboard.snow.hint;

const toggle = (pressed: boolean) => screen.getByRole('button', {name: 'Havazás', pressed});

const renderToggle = () =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <SnowToggle />
      <Toaster />
    </NextIntlClientProvider>
  );

const setDate = (month: number, day: number) => vi.setSystemTime(new Date(2026, month - 1, day, 12));

const setMouse = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({matches}) as unknown as typeof window.matchMedia;
};

beforeEach(() => {
  vi.useFakeTimers({toFake: ['Date']});
  setMouse(false);
});

afterEach(() => {
  act(() => toast.remove());
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

describe('SnowToggle', () => {
  it.each([[12, 1], [12, 31], [1, 1], [1, 31]])('offers the snow on %i/%i', (month, day) => {
    setDate(month, day);
    renderToggle();
    expect(toggle(false)).toBeTruthy();
  });

  it.each([[11, 30], [2, 1], [7, 15]])('is not there on %i/%i, even if the snow was left on', (month, day) => {
    localStorage.setItem('worf-dashboard-snow', 'on');
    setDate(month, day);
    renderToggle();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('snowfall')).toBeNull();
  });

  it('starts the snow only when it is switched on, and stops it when switched off', async () => {
    setDate(12, 26);
    renderToggle();
    expect(screen.queryByTestId('snowfall')).toBeNull();

    fireEvent.click(toggle(false));
    expect(await screen.findByTestId('snowfall')).toBeTruthy();

    fireEvent.click(toggle(true));
    expect(screen.queryByTestId('snowfall')).toBeNull();
  });

  it('remembers the choice for the next visit', async () => {
    setDate(12, 26);
    const first = renderToggle();
    act(() => toggle(false).click());
    first.unmount();

    renderToggle();
    expect(toggle(true)).toBeTruthy();
    expect(await screen.findByTestId('snowfall')).toBeTruthy();
  });

  it('tells how to build a snowman where there is a mouse to build it with', () => {
    setDate(12, 26);
    setMouse(true);
    renderToggle();
    fireEvent.click(toggle(false));
    expect(screen.getByText(HINT)).toBeTruthy();
  });

  it('does not promise a snowman on a touch screen', () => {
    setDate(12, 26);
    renderToggle();
    fireEvent.click(toggle(false));
    expect(screen.queryByText(HINT)).toBeNull();
  });
});
