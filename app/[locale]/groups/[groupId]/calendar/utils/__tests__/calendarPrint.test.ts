import {describe, expect, it} from 'vitest';
import type {GroupCalendarEventItem} from '../../types';
import {buildPrintHtml, expandOccurrences, occurrencesOnDay, printDays, styleCalendars} from '../calendarPrint';

const ev = (over: Partial<GroupCalendarEventItem>): GroupCalendarEventItem => ({
  id: 'e', calendarId: 'c1', name: 'Esemény', kind: 'event', location: null, allDay: false,
  startAt: null, endAt: null, timezone: null, rrule: null, untilAt: null, countN: null,
  isGlobal: false, isCancelled: false, raw: {}, ...over
});
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const range = (from: Date, to: Date) => [from, to] as const;

describe('expandOccurrences', () => {
  it('napi ismétlés count-tal csak annyiszor jelenik meg', () => {
    const e = ev({startAt: local(2026, 6, 1, 9), endAt: local(2026, 6, 1, 10), rrule: 'FREQ=DAILY', countN: 3});
    expect(expandOccurrences(e, ...range(new Date(2026, 5, 1), new Date(2026, 6, 1)))).toHaveLength(3);
  });

  it('heti ismétlés BYDAY-jel a megadott napokra esik', () => {
    const e = ev({startAt: local(2026, 6, 1, 9), rrule: 'FREQ=WEEKLY;BYDAY=MO,WE'});
    const occ = expandOccurrences(e, ...range(new Date(2026, 5, 1), new Date(2026, 5, 15)));
    expect(occ.map((o) => o.start.getDate())).toEqual([1, 3, 8, 10]);
  });

  it('a teljes napos esemény vége kizáró (mint a képernyőn)', () => {
    const e = ev({allDay: true, startAt: local(2026, 6, 10), endAt: local(2026, 6, 12)});
    const [occ] = expandOccurrences(e, ...range(new Date(2026, 5, 1), new Date(2026, 6, 1)));
    const days = [9, 10, 11, 12].map((d) => occurrencesOnDay([occ], new Date(2026, 5, d)).length);
    expect(days).toEqual([0, 1, 1, 0]);
  });

  it('a törölt esemény kimarad', () => {
    expect(expandOccurrences(ev({startAt: local(2026, 6, 1), isCancelled: true}), new Date(2026, 0, 1), new Date(2027, 0, 1))).toEqual([]);
  });
});

describe('printDays', () => {
  it('a hónaprács egész hetekből áll, hétfővel kezdve', () => {
    const days = printDays('month', new Date(2026, 5, 15), 1);
    expect(days.length % 7).toBe(0);
    expect(days[0].getDay()).toBe(1);
  });
});

describe('buildPrintHtml', () => {
  const cals = styleCalendars([{id: 'c1', name: 'Őrjárat'}, {id: 'c2', name: 'Tűzoltók'}]);
  const labels = {title: 'Csoportnaptár', legend: 'Jelmagyarázat', allDay: 'Egész nap', noEvents: 'Nincs', continued: 'folytatódik'};

  it('minden esemény megjelenik, a hosszú cím nincs levágva, ő/ű épen marad', () => {
    const longTitle = 'Nagyonhosszúcímű'.repeat(12);
    const many = Array.from({length: 14}, (_, i) =>
      ev({id: `m${i}`, name: `Egyűlés ${i}`, calendarId: i % 2 ? 'c1' : 'c2', startAt: local(2026, 6, 15, 8 + (i % 8))}));
    const events = [...many, ev({id: 'long', name: longTitle, startAt: local(2026, 6, 15, 7)})];
    const occurrences = events.flatMap((e) => expandOccurrences(e, new Date(2026, 5, 1), new Date(2026, 6, 1)));
    for (const view of ['month', 'week', 'day'] as const) {
      const html = buildPrintHtml({view, anchor: new Date(2026, 5, 15, 12), locale: 'hu', calendars: cals, occurrences, labels});
      expect(html).toContain(longTitle);
      for (let i = 0; i < 14; i += 1) expect(html).toMatch(new RegExp(`Egyűlés ${i}(?!\\d)`));
      expect(html).not.toContain('text-overflow');
      expect(html).toContain('Őrjárat');
      expect(html).toContain('Tűzoltók');
      expect(html).toContain('Jelmagyarázat');
    }
  });

  it('naptáranként különböző szín és betűjel (fekete-fehérben is megkülönböztethető)', () => {
    expect(cals[0].color).not.toBe(cals[1].color);
    expect(cals[0].mark).not.toBe(cals[1].mark);
    expect(cals[0].borderStyle).not.toBe(cals[1].borderStyle);
  });

  it('a HTML-t escape-eli', () => {
    const occ = expandOccurrences(ev({name: '<script>x</script>', startAt: local(2026, 6, 15, 9)}), new Date(2026, 5, 1), new Date(2026, 6, 1));
    const html = buildPrintHtml({view: 'day', anchor: new Date(2026, 5, 15, 12), locale: 'hu', calendars: cals, occurrences: occ, labels});
    expect(html).not.toContain('<script>x');
  });

  it('A4 fekvő a havi és heti, álló a napi nézet', () => {
    const base = {anchor: new Date(2026, 5, 15, 12), locale: 'hu' as const, calendars: cals, occurrences: [], labels};
    expect(buildPrintHtml({...base, view: 'month'})).toContain('A4 landscape');
    expect(buildPrintHtml({...base, view: 'week'})).toContain('A4 landscape');
    expect(buildPrintHtml({...base, view: 'day'})).toContain('A4 portrait');
  });
});
