import {voteCount, voteShare} from './model';
import type {Poll} from './types';

/** Categorical palette (distinct hues, readable on white and on dark surfaces). */
export const CHART_COLORS = [
  '#2563eb', '#f97316', '#16a34a', '#9333ea', '#dc2626',
  '#0891b2', '#ca8a04', '#db2777', '#4b5563', '#65a30d'
];

export const EMPTY_COLOR = '#cbd5e1';

export type ChartKind = 'pie' | 'bar';

export interface ChartRow {
  id: string;
  label: string;
  count: number;
  /** Share of the participants, as in the results list. */
  percent: number;
  color: string;
}

export interface ChartData {
  question: string;
  rows: ChartRow[];
  totalVoters: number;
  totalVotes: number;
  isAnonymous: boolean;
  allowMultiple: boolean;
  /** Nobody voted — the chart shows an explicit empty state instead of zero-width slices. */
  empty: boolean;
}

export const colorFor = (index: number): string => CHART_COLORS[index % CHART_COLORS.length];

/**
 * Chart data of a poll. Deliberately contains no voter names: an anonymous poll must never leak them
 * and the exports only need counts.
 */
export function buildChartData(
  poll: Pick<Poll, 'question' | 'options' | 'totalVoters' | 'isAnonymous' | 'allowMultiple'>
): ChartData {
  const rows = poll.options.map((option, index) => ({
    id: option.id || String(index),
    label: option.text,
    count: voteCount(option),
    percent: voteShare(option, poll.totalVoters),
    color: colorFor(index)
  }));
  const totalVotes = rows.reduce((sum, row) => sum + row.count, 0);
  return {
    question: poll.question,
    rows,
    totalVoters: poll.totalVoters ?? 0,
    totalVotes,
    isAnonymous: poll.isAnonymous,
    allowMultiple: poll.allowMultiple,
    empty: totalVotes === 0
  };
}

export interface PieSlice {
  id: string;
  color: string;
  /** SVG path; `null` when the slice is the whole disc (drawn as a circle). */
  d: string | null;
  full: boolean;
}

const point = (cx: number, cy: number, r: number, angle: number) =>
  `${(cx + r * Math.sin(angle)).toFixed(3)} ${(cy - r * Math.cos(angle)).toFixed(3)}`;

/** Slices sized by vote count; options with no votes get no slice. */
export function pieSlices(rows: ChartRow[], cx: number, cy: number, r: number): PieSlice[] {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (total === 0) return [];
  const voted = rows.filter((row) => row.count > 0);
  if (voted.length === 1) return [{id: voted[0].id, color: voted[0].color, d: null, full: true}];

  let angle = 0;
  return voted.map((row) => {
    const sweep = (row.count / total) * Math.PI * 2;
    const next = angle + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M ${cx} ${cy} L ${point(cx, cy, r, angle)} A ${r} ${r} 0 ${large} 1 ${point(cx, cy, r, next)} Z`;
    angle = next;
    return {id: row.id, color: row.color, d, full: false};
  });
}

export interface BarRect {
  id: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  count: number;
}

/** Vertical bars in a `width × height` plot area; a zero count keeps a hairline so the 0 is visible. */
export function barRects(rows: ChartRow[], width: number, height: number): {bars: BarRect[]; max: number} {
  const max = Math.max(1, ...rows.map((row) => row.count));
  const slot = width / Math.max(1, rows.length);
  const barWidth = Math.min(64, slot * 0.7);
  const bars = rows.map((row, index) => {
    const h = row.count === 0 ? 1 : Math.max(2, (row.count / max) * height);
    return {
      id: row.id,
      index,
      x: slot * index + (slot - barWidth) / 2,
      y: height - h,
      width: barWidth,
      height: h,
      color: row.color,
      count: row.count
    };
  });
  return {bars, max};
}
