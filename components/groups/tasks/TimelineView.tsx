'use client';

import {CalendarRange, Clock} from 'lucide-react';
import {useCallback, useLayoutEffect, useMemo, useRef, useState} from 'react';
import clsx from 'clsx';
import {useTimelineData} from './useTimelineData';
import {
  Task,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_COLORS,
  PRIORITY_LABELS
} from './types';

interface TimelineViewProps {
  groupId: string;
  permissions: {
    task: { read: boolean; modify: boolean };
  };
  onTaskClick: (task: Task) => void;
  onTaskScheduleChange: (taskId: string, changes: {started_at: string; due_at: string | null}) => Promise<void>;
  tasks: Task[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_WIDTH = 76;
const SIDEBAR_WIDTH = 320;
const ROW_HEIGHT = 72;

const STATUS_BAR_COLORS: Record<string, string> = {
  TODO: 'bg-sky-500/80',
  IN_PROGRESS: 'bg-blue-500/80',
  IN_REVIEW: 'bg-emerald-500/80',
  DONE: 'bg-emerald-500/80',
  BLOCKED: 'bg-red-500/80'
};

const PRIORITY_BAR_COLORS: Record<string, string> = {
  HIGHEST: 'bg-red-500/80',
  HIGH: 'bg-amber-500/80',
  MEDIUM: 'bg-amber-500/80',
  NORMAL: 'bg-amber-500/80',
  LOWEST: 'bg-emerald-500/60',
  LOW: 'bg-emerald-500/80'
};

function toStartOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

// Naptári napokkal számol (az időpont megmarad), így az óraátállítás sem csúsztat.
function addDays(date: Date, days: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
}

// Naptári napok különbsége (DST-biztos).
function diffDays(start: Date, end: Date) {
  return Math.round((toStartOfDay(end).getTime() - toStartOfDay(start).getTime()) / DAY_MS);
}

function startOfWeek(date: Date) {
  const value = toStartOfDay(date);
  const day = value.getDay();
  const shift = day === 0 ? -6 : 1 - day;
  value.setDate(value.getDate() + shift);
  return value;
}

function formatRangeDate(date: Date) {
  return new Intl.DateTimeFormat('hu-HU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date);
}

function formatDayLabel(date: Date) {
  return new Intl.DateTimeFormat('hu-HU', {
    month: 'short',
    day: 'numeric'
  }).format(date);
}

function formatWeekday(date: Date) {
  return new Intl.DateTimeFormat('hu-HU', {
    weekday: 'short'
  }).format(date);
}

function buildWeekSegments(days: Date[]) {
  const segments: Array<{label: string; span: number; key: string}> = [];

  days.forEach((day) => {
    const monday = startOfWeek(day);
    const key = monday.toISOString();
    const label = `${formatDayLabel(monday)} hét`;
    const last = segments[segments.length - 1];

    if (last && last.key === key) {
      last.span += 1;
      return;
    }

    segments.push({label, span: 1, key});
  });

  return segments;
}

function getBarTone(task: Task) {
  return PRIORITY_BAR_COLORS[task.priority ? task.priority.toUpperCase() : '']
    || STATUS_BAR_COLORS[task.status]
    || 'bg-sky-500/80';
}

type DragMode = 'move' | 'resize-start' | 'resize-end';

interface DragSession {
  taskId: string;
  mode: DragMode;
  pointerStartX: number;
  originalStart: Date;
  originalEnd: Date;
  originalHasDueAt: boolean;
  originalDueIso: string | null;
}

interface DraftSchedule {
  start: Date;
  end: Date;
  hasDueAt: boolean;
}

/**
 * Az eredeti ütemezésből és a napokban mért elmozdulásból kiszámolja az új szakaszt.
 * Bal szél: csak a kezdés változik; jobb szél: csak a zárás; középen húzva a hossz marad.
 * A kezdés sosem lehet a zárás után.
 */
export function computeDraft(
  mode: DragMode,
  original: {start: Date; end: Date; hasDueAt: boolean},
  deltaDays: number
): DraftSchedule {
  const {start, end, hasDueAt} = original;

  if (mode === 'move') {
    return {start: addDays(start, deltaDays), end: addDays(end, deltaDays), hasDueAt};
  }

  if (mode === 'resize-start') {
    let nextStart = addDays(start, deltaDays);
    if (hasDueAt && nextStart.getTime() > end.getTime()) {
      nextStart = new Date(end);
    }
    // Határidő nélküli feladatnál a zárás a kezdésből levezetett (kezdés + 1 nap).
    const nextEnd = hasDueAt ? end : new Date(nextStart.getTime() + DAY_MS);
    return {start: nextStart, end: nextEnd, hasDueAt};
  }

  let nextEnd = addDays(end, deltaDays);
  if (nextEnd.getTime() < start.getTime()) {
    nextEnd = new Date(start);
  }
  return {start, end: nextEnd, hasDueAt: hasDueAt || deltaDays !== 0};
}

export default function TimelineView({
  groupId: _groupId,
  permissions,
  onTaskClick,
  onTaskScheduleChange,
  tasks
}: TimelineViewProps) {
  const {items} = useTimelineData(tasks, permissions.task.read);
  const [drafts, setDrafts] = useState<Record<string, DraftSchedule>>({});
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<DragSession | null>(null);
  const draftRef = useRef<DraftSchedule | null>(null);
  const savingRef = useRef<Set<string>>(new Set());
  const suppressClickRef = useRef<string | null>(null);
  const onChangeRef = useRef(onTaskScheduleChange);
  const anchorRef = useRef<Date | null>(null);
  const prevStartRef = useRef<Date | null>(null);

  useLayoutEffect(() => {
    onChangeRef.current = onTaskScheduleChange;
  }, [onTaskScheduleChange]);

  const displayItems = useMemo(() => items.map((item) => {
    const draft = drafts[item.id];
    return draft ? {...item, start: draft.start, end: draft.end, hasDueAt: draft.hasDueAt} : item;
  }), [drafts, items]);

  // Az időtengely origója csak balra bővülhet, így a kezdés korábbra húzásakor
  // a többi kártya nem ugrik el; a görgetést az origó eltolódásával kompenzáljuk.
  let start = anchorRef.current ?? new Date();
  let end = start;
  let totalDays = 1;
  if (displayItems.length > 0) {
    const rawStart = displayItems.reduce((min, item) => item.start < min ? item.start : min, displayItems[0].start);
    const rawEnd = displayItems.reduce((max, item) => item.end > max ? item.end : max, displayItems[0].end);
    const computedStart = addDays(toStartOfDay(rawStart), -2);
    if (!anchorRef.current || computedStart.getTime() < anchorRef.current.getTime()) {
      anchorRef.current = computedStart;
    }
    start = anchorRef.current;
    end = addDays(toStartOfDay(rawEnd), 2);
    totalDays = Math.max(1, diffDays(start, end) + 1);
  }

  const startTime = start.getTime();
  useLayoutEffect(() => {
    const previous = prevStartRef.current;
    const current = new Date(startTime);
    prevStartRef.current = current;
    if (previous && current.getTime() < previous.getTime() && scrollRef.current) {
      scrollRef.current.scrollLeft += diffDays(current, previous) * DAY_WIDTH;
    }
  }, [startTime]);

  const clearDraft = useCallback((taskId: string) => {
    setDrafts((current) => {
      const next = {...current};
      delete next[taskId];
      return next;
    });
  }, []);

  const finishDrag = useCallback(async (commit: boolean) => {
    const session = sessionRef.current;
    const draft = draftRef.current;
    sessionRef.current = null;
    draftRef.current = null;
    setActiveTaskId(null);
    window.removeEventListener('pointermove', moveListenerRef.current);
    window.removeEventListener('pointerup', upListenerRef.current);
    window.removeEventListener('pointercancel', cancelListenerRef.current);

    if (!session) return;

    const startChanged = !!draft && draft.start.getTime() !== session.originalStart.getTime();
    const endChanged = !!draft && (
      draft.hasDueAt !== session.originalHasDueAt
      || (draft.hasDueAt && draft.end.getTime() !== session.originalEnd.getTime())
    );

    if (!commit || !draft || (!startChanged && !endChanged)) {
      clearDraft(session.taskId);
      return;
    }

    suppressClickRef.current = session.taskId;
    savingRef.current.add(session.taskId);
    try {
      await onChangeRef.current(session.taskId, {
        // A nem érintett mező eredeti értéke változatlanul megy vissza.
        started_at: startChanged ? draft.start.toISOString() : session.originalStart.toISOString(),
        due_at: !draft.hasDueAt
          ? null
          : endChanged ? draft.end.toISOString() : session.originalDueIso
      });
    } catch {
      // Hiba esetén a draft eldobásával az eredeti állapot látszik újra.
    } finally {
      savingRef.current.delete(session.taskId);
      clearDraft(session.taskId);
    }
  }, [clearDraft]);

  const moveListenerRef = useRef<(event: PointerEvent) => void>(() => undefined);
  const upListenerRef = useRef<() => void>(() => undefined);
  const cancelListenerRef = useRef<() => void>(() => undefined);

  const beginDrag = useCallback((
    item: {id: string; start: Date; end: Date; hasDueAt: boolean; task: Task},
    mode: DragMode,
    event: React.PointerEvent
  ) => {
    if (!permissions.task.modify || savingRef.current.has(item.id) || event.button > 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    sessionRef.current = {
      taskId: item.id,
      mode,
      pointerStartX: event.clientX,
      originalStart: item.start,
      originalEnd: item.end,
      originalHasDueAt: item.hasDueAt,
      originalDueIso: item.task.due_at ?? null
    };
    draftRef.current = null;
    setActiveTaskId(item.id);

    moveListenerRef.current = (moveEvent: PointerEvent) => {
      const session = sessionRef.current;
      if (!session) return;
      const deltaDays = Math.round((moveEvent.clientX - session.pointerStartX) / DAY_WIDTH);
      const draft = computeDraft(session.mode, {
        start: session.originalStart,
        end: session.originalEnd,
        hasDueAt: session.originalHasDueAt
      }, deltaDays);
      draftRef.current = deltaDays === 0 ? null : draft;
      setDrafts((current) => {
        if (deltaDays === 0) {
          if (!(session.taskId in current)) return current;
          const next = {...current};
          delete next[session.taskId];
          return next;
        }
        return {...current, [session.taskId]: draft};
      });
    };
    upListenerRef.current = () => {
      void finishDrag(true);
    };
    cancelListenerRef.current = () => {
      void finishDrag(false);
    };

    window.addEventListener('pointermove', moveListenerRef.current);
    window.addEventListener('pointerup', upListenerRef.current);
    window.addEventListener('pointercancel', cancelListenerRef.current);
  }, [finishDrag, permissions.task.modify]);

  useLayoutEffect(() => () => {
    window.removeEventListener('pointermove', moveListenerRef.current);
    window.removeEventListener('pointerup', upListenerRef.current);
    window.removeEventListener('pointercancel', cancelListenerRef.current);
  }, []);

  if (!permissions.task.read) {
    return null;
  }

  if (items.length === 0) {
    return (
      <div className="flex h-full w-full min-w-0 flex-1 items-center justify-center rounded-lg border border-border bg-surface-2">
        <div className="flex flex-col items-center gap-3 text-center text-[var(--text-tertiary)]">
          <CalendarRange size={42} className="opacity-60" />
          <div>
            <p className="font-medium text-[var(--text-secondary)]">Nincs feladat ebben az időszakban</p>
            <p className="text-sm">A timeline a betöltött és érvényes dátummal rendelkező feladatokból épül fel.</p>
          </div>
        </div>
      </div>
    );
  }

  const days = Array.from({length: totalDays}, (_, index) => addDays(start, index));
  const weekSegments = buildWeekSegments(days);
  const today = toStartOfDay(new Date()).getTime();
  const timelineWidth = totalDays * DAY_WIDTH;
  const activeDragTaskId = activeTaskId;

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface-1">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
        <div>
          <h2 className="text-lg font-medium text-[var(--text-primary)]">Idővonal</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {formatRangeDate(start)} - {formatRangeDate(end)}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
          <Clock size={15} />
          <span>{items.length} feladat</span>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        <div
          className="min-h-full"
          style={{minWidth: SIDEBAR_WIDTH + timelineWidth}}
        >
          <div className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
            <div className="flex">
              <div
                className="sticky left-0 z-30 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur"
                style={{width: SIDEBAR_WIDTH}}
              >
                <div className="flex h-10 items-center px-4 text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--text-tertiary)]">
                  Feladatok
                </div>
                <div className="flex h-12 items-center px-4 text-xs text-[var(--text-tertiary)]">
                  Összefoglaló, státusz, prioritás
                </div>
              </div>

              <div className="shrink-0" style={{width: timelineWidth}}>
                <div
                  className="grid h-10 border-b border-[var(--border-subtle)]"
                  style={{gridTemplateColumns: `repeat(${totalDays}, minmax(${DAY_WIDTH}px, 1fr))`}}
                >
                  {weekSegments.map((segment) => (
                    <div
                      key={segment.key}
                      className="flex items-center border-r border-[var(--border-subtle)] px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--text-tertiary)] last:border-r-0"
                      style={{gridColumn: `span ${segment.span} / span ${segment.span}`}}
                    >
                      {segment.label}
                    </div>
                  ))}
                </div>

                <div
                  className="grid h-12"
                  style={{gridTemplateColumns: `repeat(${totalDays}, minmax(${DAY_WIDTH}px, 1fr))`}}
                >
                  {days.map((day) => {
                    const isToday = toStartOfDay(day).getTime() === today;
                    return (
                      <div
                        key={day.toISOString()}
                        className={clsx(
                          'flex flex-col justify-center border-r border-[var(--border-subtle)] px-2 text-center last:border-r-0',
                          isToday && 'bg-accent/10'
                        )}
                      >
                        <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-tertiary)]">
                          {formatWeekday(day)}
                        </span>
                        <span className={clsx('text-sm font-medium', isToday ? 'text-accent' : 'text-[var(--text-primary)]')}>
                          {formatDayLabel(day)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="relative">
            {displayItems.map((item) => {
               const normalizedStart = new Date(item.start);
               const normalizedEnd = new Date(item.end);
               if (Number.isNaN(normalizedStart.getTime()) || Number.isNaN(normalizedEnd.getTime())) {
                 return null;
               }

               const startIndex = diffDays(start, normalizedStart);
               const endIndex = Math.max(startIndex, diffDays(start, normalizedEnd));
               const leftPx = startIndex * DAY_WIDTH;
               const widthPx = (endIndex - startIndex + 1) * DAY_WIDTH;
               const barTone = getBarTone(item.task);
               const issueKey = item.task.issue_key || item.name;
               const priorityLabel = item.task.priority ? (PRIORITY_LABELS[item.task.priority] || item.task.priority) : null;
               const statusLabel = STATUS_LABELS[item.task.status as keyof typeof STATUS_LABELS] || item.task.status;

              const isDragging = activeDragTaskId === item.id;

              return (
                <div
                  key={item.id}
                  className="flex border-b border-[var(--border-subtle)] last:border-b-0"
                  style={{height: ROW_HEIGHT}}
                >
                  <button
                    type="button"
                    onClick={() => onTaskClick(item.task)}
                    className="sticky left-0 z-10 flex shrink-0 items-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 text-left backdrop-blur transition-colors hover:bg-[var(--bg-hover)]"
                    style={{width: SIDEBAR_WIDTH, height: ROW_HEIGHT}}
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={clsx('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium', STATUS_COLORS[item.task.status as keyof typeof STATUS_COLORS] || 'border-border bg-surface-2 text-fg-secondary')}>
                          {statusLabel}
                        </span>
                        {priorityLabel ? (
                          <span className={clsx('inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium', PRIORITY_COLORS[item.task.priority] || 'border-border bg-surface-2 text-fg-secondary')}>
                            {priorityLabel}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  <div
                    className="relative shrink-0"
                    style={{width: timelineWidth, height: ROW_HEIGHT}}
                  >
                    <div
                      className="absolute inset-0 grid"
                      style={{gridTemplateColumns: `repeat(${totalDays}, minmax(${DAY_WIDTH}px, 1fr))`}}
                    >
                      {days.map((day) => {
                        const isToday = toStartOfDay(day).getTime() === today;
                        return (
                          <div
                            key={`${item.id}-${day.toISOString()}`}
                            className={clsx(
                              'border-r border-[var(--border-subtle)] last:border-r-0',
                              isToday && 'bg-accent/5'
                            )}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={item.isDisabled}
                      onClick={() => {
                        if (suppressClickRef.current === item.id) {
                          suppressClickRef.current = null;
                          return;
                        }

                        onTaskClick(item.task);
                      }}
                      onPointerDown={(event) => beginDrag(item, 'move', event)}
                      className={clsx(
                         'absolute top-1/2 z-10 flex h-9 min-w-[60px] -translate-y-1/2 items-center overflow-hidden rounded-full border border-white/10 px-3 text-left transition-all',
                        barTone,
                        permissions.task.modify && 'cursor-grab active:cursor-grabbing',
                        !item.isDisabled && !isDragging && 'hover:-translate-y-[52%] hover:brightness-110',
                        isDragging && 'z-20 brightness-110 ring-2 ring-accent'
                      )}
                      style={{
                        left: leftPx + 6,
                        width: Math.max(widthPx - 12, 60),
                        touchAction: permissions.task.modify ? 'none' : undefined
                      }}
                      title={`${item.name} (${issueKey})`}
                    >
                      <span
                        className="absolute inset-y-0 left-0 bg-black/15"
                        style={{width: `${item.progress}%`}}
                      />
                      {permissions.task.modify ? (
                        <span
                          role="presentation"
                          onPointerDown={(event) => beginDrag(item, 'resize-start', event)}
                          className="absolute left-1 top-1/2 h-6 w-2 -translate-y-1/2 rounded-full bg-white/60 shadow-sm"
                        />
                      ) : null}
                      {permissions.task.modify ? (
                        <span
                          role="presentation"
                          onPointerDown={(event) => beginDrag(item, 'resize-end', event)}
                          className="absolute right-1 top-1/2 h-6 w-2 -translate-y-1/2 rounded-full bg-white/60 shadow-sm"
                        />
                      ) : null}
                      <span className="relative flex min-w-0 items-center gap-2">
                        {!item.hasDueAt ? (
                          <span className="h-2.5 w-2.5 rounded-full bg-white/85 shadow-sm" />
                        ) : null}
                        <span className="truncate text-xs font-medium text-white/95">
                          {issueKey}
                        </span>
                      </span>
                    </button>

                    {isDragging ? (
                      <>
                        <div
                          className="absolute top-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-secondary)] backdrop-blur"
                           style={{left: Math.max(0, leftPx)}}
                         >
                           Elkezdve {formatDayLabel(item.start)}
                         </div>
                        <div
                          className="absolute top-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-secondary)] backdrop-blur"
                           style={{left: Math.max(0, leftPx + widthPx - 110)}}
                         >
                           Határidő {formatDayLabel(item.end)}
                         </div>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
