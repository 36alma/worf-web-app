'use client';

import {useMemo, useState} from 'react';
import {useTranslations} from 'next-intl';
import toast from 'react-hot-toast';
import {BarChart3, FileDown, ImageDown, PieChart} from 'lucide-react';

import Button from '@/components/ui/Button';
import {barRects, buildChartData, EMPTY_COLOR, pieSlices, type ChartKind} from '@/lib/polls/chart';
import {exportChartPdf, exportChartPng, type ExportLabels} from '@/lib/polls/exportChart';
import type {Poll} from '@/lib/polls/types';

type ChartPoll = Pick<Poll, 'question' | 'options' | 'totalVoters' | 'isAnonymous' | 'allowMultiple'>;

/** Pie / column chart of the tally with PNG and PDF export. Shows counts and percentages only — never voter names. */
export default function PollChart({poll}: {poll: ChartPoll}) {
  const t = useTranslations('polls');
  const [kind, setKind] = useState<ChartKind>('pie');
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);
  const data = useMemo(() => buildChartData(poll), [poll]);

  const labels = (): ExportLabels => ({
    summary: `${t('results.voters', {count: data.totalVoters})} · ${t('results.votes', {count: data.totalVotes})}`,
    anonymous: data.isAnonymous ? t('results.anonymous_note') : null,
    noVotes: t('chart.no_votes'),
    percentNote: data.allowMultiple ? t('chart.percent_note') : null,
    legendVotes: (count) => t('results.votes', {count})
  });

  const run = async (format: 'png' | 'pdf') => {
    setBusy(format);
    try {
      await (format === 'png' ? exportChartPng : exportChartPdf)(data, kind, labels());
    } catch {
      toast.error(t('chart.export_error'));
    } finally {
      setBusy(null);
    }
  };

  const slices = pieSlices(data.rows, 100, 100, 90);
  const plotW = 520;
  const plotH = 180;
  const {bars, max} = barRects(data.rows, plotW, plotH);

  return (
    <section className="space-y-3" aria-label={t('chart.title')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t('chart.title')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t('chart.type')} className="inline-flex overflow-hidden rounded-md border border-[var(--border-default)]">
            {(['pie', 'bar'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
                className={`inline-flex h-8 items-center gap-1.5 px-3 text-[13px] transition-colors ${
                  kind === value ? 'bg-accent text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {value === 'pie' ? <PieChart className="h-3.5 w-3.5" /> : <BarChart3 className="h-3.5 w-3.5" />}
                {t(`chart.${value}`)}
              </button>
            ))}
          </div>
          <Button size="sm" variant="secondary" startIcon={<ImageDown className="h-3.5 w-3.5" />} disabled={busy !== null} onClick={() => run('png')}>
            {t('chart.export_png')}
          </Button>
          <Button size="sm" variant="secondary" startIcon={<FileDown className="h-3.5 w-3.5" />} disabled={busy !== null} onClick={() => run('pdf')}>
            {t('chart.export_pdf')}
          </Button>
        </div>
      </div>

      <div className="flex justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        {kind === 'pie' ? (
          <svg viewBox="0 0 200 200" className="h-56 w-56" role="img" aria-label={t('chart.pie')}>
            {data.empty ? (
              <>
                <circle cx="100" cy="100" r="90" fill="none" stroke={EMPTY_COLOR} strokeWidth="2" strokeDasharray="4 4" />
                <text x="100" y="104" textAnchor="middle" fontSize="11" fill="currentColor" className="text-[var(--text-tertiary)]">
                  {t('chart.no_votes')}
                </text>
              </>
            ) : (
              slices.map((slice) =>
                slice.full ? (
                  <circle key={slice.id} cx="100" cy="100" r="90" fill={slice.color} />
                ) : (
                  <path key={slice.id} d={slice.d ?? ''} fill={slice.color} stroke="var(--bg-surface)" strokeWidth="1.5" />
                )
              )
            )}
          </svg>
        ) : (
          <svg viewBox={`0 0 ${plotW + 40} ${plotH + 50}`} className="h-56 w-full max-w-xl" role="img" aria-label={t('chart.bar')}>
            <g transform="translate(32 16)">
              <line x1="0" y1={plotH} x2={plotW} y2={plotH} stroke="currentColor" className="text-[var(--border-default)]" />
              <text x="-6" y="4" textAnchor="end" fontSize="10" fill="currentColor" className="text-[var(--text-tertiary)]">{max}</text>
              <text x="-6" y={plotH + 3} textAnchor="end" fontSize="10" fill="currentColor" className="text-[var(--text-tertiary)]">0</text>
              {bars.map((bar) => (
                <g key={bar.id}>
                  <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill={bar.color} rx="2" />
                  <text x={bar.x + bar.width / 2} y={bar.y - 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor" className="text-[var(--text-primary)]">
                    {bar.count}
                  </text>
                  <text x={bar.x + bar.width / 2} y={plotH + 15} textAnchor="middle" fontSize="10" fill="currentColor" className="text-[var(--text-tertiary)]">
                    {bar.index + 1}
                  </text>
                </g>
              ))}
              {data.empty && (
                <text x={plotW / 2} y={plotH / 2} textAnchor="middle" fontSize="12" fill="currentColor" className="text-[var(--text-tertiary)]">
                  {t('chart.no_votes')}
                </text>
              )}
            </g>
          </svg>
        )}
      </div>

      <ul className="space-y-1.5" aria-label={t('chart.legend')}>
        {data.rows.map((row, index) => (
          <li key={row.id} className="flex items-start gap-2 text-sm">
            <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{backgroundColor: row.color}} aria-hidden />
            <span className="min-w-0 flex-1 break-words text-[var(--text-primary)]">
              {index + 1}. {row.label}
            </span>
            <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
              {t('results.votes', {count: row.count})} · {row.percent}%
            </span>
          </li>
        ))}
      </ul>
      {data.allowMultiple && <p className="text-xs text-[var(--text-tertiary)]">{t('chart.percent_note')}</p>}
    </section>
  );
}
