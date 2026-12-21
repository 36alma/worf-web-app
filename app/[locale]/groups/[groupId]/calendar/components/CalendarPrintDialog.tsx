'use client';

import {useMemo, useState} from 'react';
import {Printer} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import type {CalendarCopy, GroupCalendarEventItem, GroupCalendarItem, SupportedLocale} from '../types';
import {mapEventsPayload} from '../utils/calendarMappers';
import {
  buildPrintHtml,
  expandOccurrences,
  printDays,
  styleCalendars,
  weekStartFor,
  type PrintView
} from '../utils/calendarPrint';
import {worfFetch} from '../utils/worfCalendarClient';

interface CalendarPrintDialogProps {
  open: boolean;
  onClose: () => void;
  copy: CalendarCopy;
  locale: SupportedLocale;
  groupId: string;
  calendars: GroupCalendarItem[];
  initialView: PrintView;
  initialDate: Date;
}

const toDateInput = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

/** Prints through a hidden iframe: the browser's own print dialog (also "save as PDF") renders ő/ű correctly. */
function printHtml(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  const cleanup = () => frame.remove();
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener('afterprint', cleanup);
    win.focus();
    win.print();
    setTimeout(cleanup, 120_000);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

export default function CalendarPrintDialog({
  open,
  onClose,
  copy,
  locale,
  groupId,
  calendars,
  initialView,
  initialDate
}: CalendarPrintDialogProps) {
  const [view, setView] = useState<PrintView>(initialView);
  const [date, setDate] = useState(toDateInput(initialDate));
  const [selected, setSelected] = useState<string[]>(() => calendars.map((calendar) => calendar.id));
  const [busy, setBusy] = useState(false);
  const styles = useMemo(() => styleCalendars(calendars), [calendars]);
  const p = copy.print;

  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));

  const handlePrint = async () => {
    const anchor = new Date(`${date}T12:00:00`);
    if (Number.isNaN(anchor.getTime()) || selected.length === 0) return;

    setBusy(true);
    try {
      const chosen = styles.filter((style) => selected.includes(style.id));
      const events: GroupCalendarEventItem[] = [];
      for (const calendar of chosen) {
        const payload = await worfFetch({
          path: '/v1/group/calendar/event/get',
          locale,
          body: {group_id: groupId, group_calendar_id: calendar.id, include_cancelled: false}
        });
        events.push(...mapEventsPayload(payload, calendar.id));
      }

      const days = printDays(view, anchor, weekStartFor(locale));
      const from = days[0];
      const to = new Date(days[days.length - 1]);
      to.setDate(to.getDate() + 1);
      const occurrences = events.flatMap((event) => expandOccurrences(event, from, to));

      printHtml(
        buildPrintHtml({
          view,
          anchor,
          locale,
          calendars: chosen,
          occurrences,
          labels: {title: p.documentTitle, legend: p.legend, allDay: copy.allDay, noEvents: p.noEvents, continued: p.continued}
        })
      );
      onClose();
    } catch {
      toast.error(p.error);
    } finally {
      setBusy(false);
    }
  };

  const views: Array<{value: PrintView; label: string; hint: string}> = [
    {value: 'month', label: copy.month, hint: p.landscape},
    {value: 'week', label: copy.week, hint: p.landscape},
    {value: 'day', label: copy.day, hint: p.portrait}
  ];

  return (
    <Modal
      open={open}
      title={p.title}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            {copy.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handlePrint}
            loading={busy}
            disabled={busy || selected.length === 0 || !date}
            startIcon={<Printer size={16} strokeWidth={1.75} />}
          >
            {p.print}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-[var(--text-primary)]">{p.view}</legend>
          <div className="flex flex-wrap gap-2">
            {views.map((item) => (
              <label
                key={item.value}
                className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${
                  view === item.value ? 'border-[var(--accent)] bg-[var(--bg-hover)]' : 'border-[var(--border-default)]'
                }`}
              >
                <input type="radio" name="print-view" className="sr-only" checked={view === item.value} onChange={() => setView(item.value)} />
                <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                <span className="ml-2 text-xs text-[var(--text-tertiary)]">{item.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[var(--text-primary)]">{p.date}</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="block h-9 rounded-md border border-[var(--border-default)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)]"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-[var(--text-primary)]">{copy.calendarLabel}</legend>
          <ul className="space-y-1.5">
            {styles.map((style) => (
              <li key={style.id}>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-primary)]">
                  <input type="checkbox" checked={selected.includes(style.id)} onChange={() => toggle(style.id)} />
                  <span
                    className="inline-flex min-w-[1.4rem] justify-center rounded border border-black px-1 text-[11px] font-bold text-white"
                    style={{backgroundColor: style.color}}
                    aria-hidden
                  >
                    {style.mark}
                  </span>
                  <span className="break-words">{style.name}</span>
                </label>
              </li>
            ))}
          </ul>
          {selected.length === 0 && <p className="text-xs text-[var(--danger,#dc2626)]">{p.pickOne}</p>}
        </fieldset>

        <p className="text-xs text-[var(--text-tertiary)]">{p.hint}</p>
      </div>
    </Modal>
  );
}
