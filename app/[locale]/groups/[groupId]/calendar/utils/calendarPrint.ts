import type {GroupCalendarEventItem, GroupCalendarItem, SupportedLocale} from '../types';

export type PrintView = 'month' | 'week' | 'day';

export interface PrintOccurrence {
  key: string;
  calendarId: string;
  title: string;
  location: string | null;
  allDay: boolean;
  start: Date;
  /** For all-day events the (exclusive) end date; for timed events the end time (equal to start when unknown). */
  end: Date;
}

const DAY_MS = 86_400_000;
const MAX_ITERATIONS = 5000;

const startOfDay = (date: Date) => {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
};

const addDays = (date: Date, days: number) => {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
};

const parse = (value: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const BYDAY: Record<string, number> = {SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6};

interface Rule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byDay: number[];
  count: number | null;
  until: Date | null;
}

function parseRule(event: GroupCalendarEventItem): Rule | null {
  if (!event.rrule) return null;
  const parts = Object.fromEntries(
    event.rrule
      .replace(/^RRULE:/i, '')
      .split(';')
      .map((part) => part.split('=') as [string, string])
      .filter(([key, value]) => key && value)
      .map(([key, value]) => [key.toUpperCase(), value])
  ) as Record<string, string>;
  const freq = parts.FREQ?.toUpperCase();
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') return null;
  const ruleCount = Number(parts.COUNT);
  return {
    freq,
    interval: Math.max(1, Number(parts.INTERVAL) || 1),
    byDay: (parts.BYDAY ?? '')
      .split(',')
      .map((code) => BYDAY[code.slice(-2).toUpperCase()])
      .filter((value) => value !== undefined),
    count: event.countN ?? (Number.isFinite(ruleCount) && ruleCount > 0 ? ruleCount : null),
    until: parse(event.untilAt) ?? (parts.UNTIL ? parse(parts.UNTIL.replace(/^(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3')) : null)
  };
}

/** Start times of a repeating event, in order, beginning with the event's own start. */
function* repeatStarts(first: Date, rule: Rule): Generator<Date> {
  if (rule.freq === 'WEEKLY' && rule.byDay.length > 0) {
    const weekAnchor = addDays(startOfDay(first), -first.getDay());
    for (let day = 0; day < MAX_ITERATIONS * 7; day += 1) {
      const date = addDays(first, day);
      const weekIndex = Math.floor((startOfDay(date).getTime() - weekAnchor.getTime()) / (7 * DAY_MS));
      if (weekIndex % rule.interval === 0 && rule.byDay.includes(date.getDay())) yield date;
    }
    return;
  }

  for (let i = 0; i < MAX_ITERATIONS; i += 1) {
    const date = new Date(first);
    if (rule.freq === 'DAILY') date.setDate(first.getDate() + i * rule.interval);
    else if (rule.freq === 'WEEKLY') date.setDate(first.getDate() + i * 7 * rule.interval);
    else if (rule.freq === 'MONTHLY') {
      date.setDate(1);
      date.setMonth(first.getMonth() + i * rule.interval);
      const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      if (first.getDate() > lastDay) continue; // e.g. the 31st in a 30-day month: skipped, like RFC 5545
      date.setDate(first.getDate());
    } else {
      date.setFullYear(first.getFullYear() + i * rule.interval);
      if (date.getMonth() !== first.getMonth()) continue; // 29 Feb in a non-leap year
    }
    yield date;
  }
}

const toOccurrence = (event: GroupCalendarEventItem, start: Date, spanMs: number, index: number): PrintOccurrence => {
  const end = new Date(start.getTime() + spanMs);
  return {
    key: `${event.id}:${index}`,
    calendarId: event.calendarId,
    title: event.name,
    location: event.location,
    allDay: event.allDay,
    start: event.allDay ? startOfDay(start) : start,
    end
  };
};

/** Occurrences of an event overlapping `[from, to)`. Series are expanded from the base rule. */
export function expandOccurrences(event: GroupCalendarEventItem, from: Date, to: Date): PrintOccurrence[] {
  if (event.isCancelled) return [];
  const start = parse(event.startAt);
  if (!start) return [];
  const rawEnd = parse(event.endAt);

  let spanMs: number;
  if (event.allDay) {
    // The all-day end date is exclusive (as on screen); no or inverted end means a single day.
    const days = rawEnd ? Math.round((startOfDay(rawEnd).getTime() - startOfDay(start).getTime()) / DAY_MS) : 1;
    spanMs = Math.max(1, days) * DAY_MS;
  } else {
    spanMs = rawEnd ? Math.max(0, rawEnd.getTime() - start.getTime()) : 0;
  }

  const overlaps = (occStart: Date) => {
    const occEnd = event.allDay ? addDays(startOfDay(occStart), Math.round(spanMs / DAY_MS)) : new Date(occStart.getTime() + spanMs);
    const effectiveEnd = Math.max(occEnd.getTime(), occStart.getTime() + 1);
    return occStart.getTime() < to.getTime() && effectiveEnd > from.getTime();
  };

  const rule = parseRule(event);
  if (!rule) {
    return overlaps(start) ? [toOccurrence(event, start, spanMs, 0)] : [];
  }

  const result: PrintOccurrence[] = [];
  let produced = 0;
  for (const occStart of repeatStarts(start, rule)) {
    if (rule.count !== null && produced >= rule.count) break;
    if (rule.until && occStart.getTime() > rule.until.getTime() + (event.allDay ? DAY_MS : 0)) break;
    if (occStart.getTime() >= to.getTime()) break;
    if (overlaps(occStart)) result.push(toOccurrence(event, occStart, spanMs, produced));
    produced += 1;
  }
  return result;
}

export const weekStartFor = (locale: SupportedLocale) => (locale === 'en' ? 0 : 1);

/** The days a printout covers: whole weeks for the month grid, 7 days for a week, one day. */
export function printDays(view: PrintView, anchor: Date, weekStart: number): Date[] {
  const day = startOfDay(anchor);
  if (view === 'day') return [day];

  const alignToWeek = (date: Date) => addDays(date, -((date.getDay() - weekStart + 7) % 7));
  if (view === 'week') {
    const first = alignToWeek(day);
    return Array.from({length: 7}, (_, i) => addDays(first, i));
  }

  const firstOfMonth = new Date(day.getFullYear(), day.getMonth(), 1);
  const lastOfMonth = new Date(day.getFullYear(), day.getMonth() + 1, 0);
  const first = alignToWeek(firstOfMonth);
  const weeks = Math.ceil((Math.round((startOfDay(lastOfMonth).getTime() - first.getTime()) / DAY_MS) + 1) / 7);
  return Array.from({length: weeks * 7}, (_, i) => addDays(first, i));
}

export function occurrencesOnDay(occurrences: PrintOccurrence[], day: Date): PrintOccurrence[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  return occurrences
    .filter((occ) => occ.start.getTime() < dayEnd && Math.max(occ.end.getTime(), occ.start.getTime() + 1) > dayStart)
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title));
}

// ─── HTML ───────────────────────────────────────────────────────────

/** Dark enough for white text, and distinguishable from each other. */
export const CALENDAR_COLORS = [
  '#1d4ed8', '#b45309', '#15803d', '#7e22ce', '#b91c1c',
  '#0e7490', '#a16207', '#be185d', '#374151', '#4d7c0f'
];
/** Border styles repeat the colour coding in black-and-white prints. */
const BORDER_STYLES = ['solid', 'dashed', 'dotted', 'double'] as const;

export interface PrintCalendarStyle {
  id: string;
  name: string;
  color: string;
  /** Short mark (A, B, C …) printed in front of every event — works without colour. */
  mark: string;
  borderStyle: (typeof BORDER_STYLES)[number];
}

export function styleCalendars(calendars: Pick<GroupCalendarItem, 'id' | 'name'>[]): PrintCalendarStyle[] {
  return calendars.map((calendar, index) => ({
    id: calendar.id,
    name: calendar.name,
    color: CALENDAR_COLORS[index % CALENDAR_COLORS.length],
    mark: String.fromCharCode(65 + (index % 26)) + (index >= 26 ? String(Math.floor(index / 26)) : ''),
    borderStyle: BORDER_STYLES[index % BORDER_STYLES.length]
  }));
}

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char] as string));

export interface PrintLabels {
  title: string;
  legend: string;
  allDay: string;
  noEvents: string;
  continued: string;
}

export interface PrintOptions {
  view: PrintView;
  anchor: Date;
  locale: SupportedLocale;
  calendars: PrintCalendarStyle[];
  occurrences: PrintOccurrence[];
  labels: PrintLabels;
}

const CSS = (landscape: boolean, dense: boolean) => `
@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 9mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #111; font-size: ${dense ? '7pt' : '8.5pt'}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 15pt; margin: 0 0 1mm; }
.sub { font-size: 8pt; color: #444; margin: 0 0 2mm; }
.legend { display: flex; flex-wrap: wrap; gap: 1mm 4mm; margin: 0 0 3mm; padding: 1.5mm 2mm; border: 0.3mm solid #999; font-size: 8pt; }
.legend span.i { display: inline-flex; align-items: center; gap: 1.2mm; }
.mark { display: inline-block; min-width: 3.6mm; padding: 0 0.8mm; text-align: center; font-weight: 700; font-size: 7pt; line-height: 3.6mm; color: #fff; background: var(--c); border: 0.35mm solid #000; border-radius: 0.8mm; }
.ev { margin: 0 0 0.8mm; padding: 0.6mm 1mm 0.6mm 1.2mm; border-left: 1.1mm var(--bs) var(--c); background: color-mix(in srgb, var(--c) 12%, #fff); break-inside: avoid; overflow-wrap: anywhere; word-break: break-word; line-height: 1.25; }
.ev .tm { font-weight: 600; margin-right: 1mm; white-space: nowrap; }
.ev .loc { display: block; color: #444; font-size: 0.9em; }
.ev .cont { color: #555; font-style: italic; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { border: 0.3mm solid #888; vertical-align: top; padding: 1mm; }
th { background: #eee; font-size: 8pt; padding: 1mm; text-align: center; }
tr { break-inside: avoid; }
td.out { background: #f5f5f5; color: #777; }
.dn { font-weight: 700; margin-bottom: 0.8mm; }
.month td { height: ${landscape ? '27mm' : '35mm'}; }
.week td { height: 150mm; }
.week .dh { font-weight: 700; text-align: center; }
.list td { padding: 1.5mm; }
.list td.t { width: 28mm; white-space: nowrap; font-weight: 600; }
.list td.c { width: 38mm; }
.empty { padding: 6mm; text-align: center; color: #555; border: 0.3mm dashed #888; }
`;

export function buildPrintHtml(options: PrintOptions): string {
  const {view, anchor, locale, calendars, occurrences, labels} = options;
  const weekStart = weekStartFor(locale);
  const intl = locale === 'en' ? 'en-GB' : 'hu-HU';
  const days = printDays(view, anchor, weekStart);
  const styleOf = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intl, opts);
  const timeFmt = fmt({hour: '2-digit', minute: '2-digit'});

  const heading =
    view === 'month'
      ? fmt({year: 'numeric', month: 'long'}).format(anchor)
      : view === 'week'
        ? `${fmt({dateStyle: 'long'}).format(days[0])} – ${fmt({dateStyle: 'long'}).format(days[6])}`
        : fmt({dateStyle: 'full'}).format(anchor);

  const mark = (calendarId: string) => {
    const style = styleOf.get(calendarId);
    return style
      ? `<span class="mark" style="--c:${style.color}" title="${escapeHtml(style.name)}">${escapeHtml(style.mark)}</span>`
      : '';
  };
  const evStyle = (calendarId: string) => {
    const style = styleOf.get(calendarId);
    return style ? `--c:${style.color};--bs:${style.borderStyle}` : '--c:#555;--bs:solid';
  };

  const timeLabel = (occ: PrintOccurrence, day: Date) => {
    if (occ.allDay) return labels.allDay;
    const dayStart = startOfDay(day).getTime();
    const startsToday = occ.start.getTime() >= dayStart;
    const endsToday = occ.end.getTime() <= dayStart + DAY_MS;
    const from = startsToday ? timeFmt.format(occ.start) : '…';
    const to = occ.end.getTime() > occ.start.getTime() ? (endsToday ? timeFmt.format(occ.end) : '…') : '';
    return to && to !== from ? `${from}–${to}` : from;
  };

  const eventHtml = (occ: PrintOccurrence, day: Date, showCalendarName: boolean, showLocation: boolean) => {
    const style = styleOf.get(occ.calendarId);
    const cont = day.getTime() !== startOfDay(occ.start).getTime() ? ` <span class="cont">(${escapeHtml(labels.continued)})</span>` : '';
    return (
      `<div class="ev" style="${evStyle(occ.calendarId)}">` +
      `${mark(occ.calendarId)} <span class="tm">${escapeHtml(timeLabel(occ, day))}</span>` +
      `${escapeHtml(occ.title)}${cont}` +
      (showCalendarName && style ? ` <span class="cont">· ${escapeHtml(style.name)}</span>` : '') +
      (showLocation && occ.location ? `<span class="loc">${escapeHtml(occ.location)}</span>` : '') +
      `</div>`
    );
  };

  const perDay = days.map((day) => occurrencesOnDay(occurrences, day));
  const dense = view !== 'day' && perDay.some((list) => list.length > 6);
  const weekdayFmt = fmt({weekday: 'short'});

  let body = '';
  if (view === 'month') {
    const weeks = days.length / 7;
    body += '<table class="month"><thead><tr>' + days.slice(0, 7).map((d) => `<th>${escapeHtml(weekdayFmt.format(d))}</th>`).join('') + '</tr></thead><tbody>';
    for (let w = 0; w < weeks; w += 1) {
      body += '<tr>';
      for (let i = 0; i < 7; i += 1) {
        const index = w * 7 + i;
        const day = days[index];
        const out = day.getMonth() !== anchor.getMonth();
        body += `<td class="${out ? 'out' : ''}"><div class="dn">${day.getDate()}</div>${perDay[index].map((occ) => eventHtml(occ, day, false, false)).join('')}</td>`;
      }
      body += '</tr>';
    }
    body += '</tbody></table>';
  } else if (view === 'week') {
    body += '<table class="week"><thead><tr>' + days.map((d) => `<th>${escapeHtml(fmt({weekday: 'short', day: 'numeric', month: 'short'}).format(d))}</th>`).join('') + '</tr></thead><tbody><tr>';
    days.forEach((day, index) => {
      body += `<td>${perDay[index].map((occ) => eventHtml(occ, day, true, true)).join('')}</td>`;
    });
    body += '</tr></tbody></table>';
  } else if (perDay[0].length === 0) {
    body += `<div class="empty">${escapeHtml(labels.noEvents)}</div>`;
  } else {
    const day = days[0];
    body += '<table class="list"><tbody>';
    for (const occ of perDay[0]) {
      const style = styleOf.get(occ.calendarId);
      body +=
        `<tr><td class="t">${escapeHtml(timeLabel(occ, day))}</td>` +
        `<td class="c" style="${evStyle(occ.calendarId)}">${mark(occ.calendarId)} ${escapeHtml(style?.name ?? '')}</td>` +
        `<td style="overflow-wrap:anywhere"><strong>${escapeHtml(occ.title)}</strong>${occ.location ? `<span class="loc" style="display:block;color:#444">${escapeHtml(occ.location)}</span>` : ''}</td></tr>`;
    }
    body += '</tbody></table>';
  }

  const legend = calendars
    .map(
      (calendar) =>
        `<span class="i"><span class="mark" style="--c:${calendar.color}">${escapeHtml(calendar.mark)}</span>${escapeHtml(calendar.name)}</span>`
    )
    .join('');

  return (
    `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><title>${escapeHtml(labels.title)} – ${escapeHtml(heading)}</title>` +
    `<style>${CSS(view !== 'day', dense)}</style></head><body>` +
    `<h1>${escapeHtml(heading)}</h1><p class="sub">${escapeHtml(labels.title)}</p>` +
    `<div class="legend" aria-label="${escapeHtml(labels.legend)}"><strong>${escapeHtml(labels.legend)}:</strong>${legend}</div>` +
    body +
    `</body></html>`
  );
}
