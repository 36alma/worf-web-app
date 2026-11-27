import {describe, expect, it} from 'vitest';
import {translatePollApiError, translatePollStatus} from '../polls';

function fakeTranslator(known: Record<string, string>) {
  const t = ((key: string) => known[key] ?? `MISSING:${key}`) as any;
  t.has = (key: string) => key in known;
  return t;
}

describe('translatePollStatus', () => {
  it('maps a known status and falls back to the raw value', () => {
    const t = fakeTranslator({'status_enum.ACTIVE': 'Aktív'});
    expect(translatePollStatus(t, 'ACTIVE')).toBe('Aktív');
    expect(translatePollStatus(t, 'WEIRD')).toBe('WEIRD');
  });
});

describe('translatePollApiError', () => {
  const t = fakeTranslator({'errors.default': 'Hiba', 'errors.api.403': 'Nincs jog', 'list.empty': 'Más'});

  it("prefers the backend's client_message", () => {
    const error = {response: {status: 422, data: {client_message: 'Erre a szavazásra már szavaztál.'}}};
    expect(translatePollApiError(t, error)).toBe('Erre a szavazásra már szavaztál.');
  });

  it('falls back to the status text, then to the given key', () => {
    expect(translatePollApiError(t, {response: {status: 403, data: {detail: 'Forbidden'}}})).toBe('Nincs jog');
    expect(translatePollApiError(t, {response: {status: 418}})).toBe('Hiba');
    expect(translatePollApiError(t, new Error('network'), 'list.empty')).toBe('Más');
  });
});
