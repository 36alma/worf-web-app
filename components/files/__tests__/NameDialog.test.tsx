// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import messages from '@/messages/hu.json';
import NameDialog from '../NameDialog';

const onSubmit = vi.fn(async () => {});

const open = (initialValue?: string) =>
  render(
    <NextIntlClientProvider locale="hu" messages={messages} timeZone="Europe/Budapest">
      <NameDialog open title="Új mappa" label="Név" submitLabel="Létrehozás" initialValue={initialValue} onSubmit={onSubmit} onClose={() => {}} />
    </NextIntlClientProvider>
  );
const input = () => screen.getByLabelText<HTMLInputElement>('Név');
const type = (value: string) => fireEvent.change(input(), {target: {value}});
const submit = () => fireEvent.click(screen.getByRole('button', {name: 'Létrehozás'}));
const marks = () => Array.from(document.querySelectorAll('mark'), ({textContent}) => textContent);
const alerts = () => screen.queryAllByRole('alert').map(({textContent}) => textContent);

beforeEach(() => onSubmit.mockClear());
afterEach(cleanup);

describe('NameDialog', () => {
  it('takes a Hungarian name without any complaint', async () => {
    open();
    type('Tükörfúró űrlapok');
    expect(marks()).toEqual([]);
    expect(alerts()).toEqual([]);
    expect(screen.queryByText(/javasoljuk/)).toBeNull();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Tükörfúró űrlapok'));
  });

  it('marks the wrong characters while typing, says what is wrong, and does not submit', async () => {
    open();
    type('Számlák #1?');
    expect(marks()).toEqual(['#', '?']);
    expect(alerts()).toEqual([expect.stringContaining('# ?')]);
    expect(input().getAttribute('aria-invalid')).toBe('true');
    submit();
    await waitFor(() => expect(document.activeElement).toBe(input()));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('marks all of a name that is too long, and tells its length', () => {
    open();
    type('a'.repeat(260));
    expect(marks()).toEqual(['a'.repeat(260)]);
    expect(alerts()).toEqual([expect.stringMatching(/255.*260/)]);
    expect(screen.queryByText(/javasoljuk/)).toBeNull();
  });

  it('checks the name it opens with, and applies the suggested one', () => {
    open('Terv: őszi..zip');
    expect(marks()).toEqual([':', '..']);
    expect(alerts()).toHaveLength(2);
    fireEvent.click(screen.getByText(/javasoljuk/));
    expect(input().value).toBe('Terv_ őszi.zip');
    expect(marks()).toEqual([]);
    expect(alerts()).toEqual([]);
  });

  it('asks for a name when it is blank, but only on submit', async () => {
    open();
    expect(alerts()).toEqual([]);
    submit();
    await waitFor(() => expect(alerts()).toEqual([messages.validation.required]));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
