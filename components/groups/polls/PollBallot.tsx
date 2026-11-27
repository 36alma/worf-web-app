'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {AlertTriangle} from 'lucide-react';
import clsx from 'clsx';

import Button from '@/components/ui/Button';
import FieldError from '@/components/ui/FieldError';
import {validateSelection, type SelectionError} from '@/lib/polls/model';

export interface PollBallotProps {
  allowMultiple: boolean;
  maxChoices: number | null;
  options: Array<{id: string; text: string}>;
  /** Casts the vote and reports the outcome itself; the selection stays as it is for a retry. */
  onSubmit: (optionIds: string[]) => Promise<void>;
}

/**
 * The radio / checkbox ballot of the poll page (logged-in vote) — explains the selection rules before the round trip.
 */
export default function PollBallot({allowMultiple, maxChoices, options, onSubmit}: PollBallotProps) {
  const t = useTranslations('polls');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<SelectionError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const atLimit = allowMultiple && maxChoices !== null && selected.length >= maxChoices;

  const toggle = (optionId: string) => {
    setError(null);
    if (!allowMultiple) {
      setSelected([optionId]);
      return;
    }
    setSelected((current) =>
      current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]
    );
  };

  const submit = async () => {
    const problem = validateSelection({allowMultiple, maxChoices, options}, selected);
    setError(problem);
    if (problem) return;
    setSubmitting(true);
    try {
      await onSubmit(selected);
    } catch {
      // The caller reports its own failures; the selection stays for a retry.
    } finally {
      setSubmitting(false);
    }
  };

  const hint = !allowMultiple
    ? t('ballot.single_hint')
    : maxChoices !== null
      ? t('ballot.multiple_hint_max', {max: maxChoices})
      : t('ballot.multiple_hint');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-[var(--text-secondary)]">{hint}</p>
        {allowMultiple && (
          <p className="text-xs tabular-nums text-[var(--text-tertiary)]" aria-live="polite">
            {maxChoices !== null
              ? t('ballot.selected_count_max', {count: selected.length, max: maxChoices})
              : t('ballot.selected_count', {count: selected.length})}
          </p>
        )}
      </div>

      <fieldset className="space-y-2" disabled={submitting}>
        <legend className="sr-only">{hint}</legend>
        {options.map((option) => {
          const checked = selected.includes(option.id);
          const blocked = !checked && atLimit;
          return (
            <label
              key={option.id}
              className={clsx(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                checked
                  ? 'border-[var(--primary)] bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
                blocked && 'cursor-not-allowed opacity-50'
              )}
            >
              <input
                type={allowMultiple ? 'checkbox' : 'radio'}
                name="poll-ballot"
                className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                checked={checked}
                disabled={blocked}
                onChange={() => toggle(option.id)}
              />
              <span className="min-w-0 break-words">{option.text}</span>
            </label>
          );
        })}
      </fieldset>

      <FieldError messages={error ? t(`ballot.errors.${error}`, {max: maxChoices ?? 0}) : undefined} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {t('ballot.final_warning')}
        </p>
        <Button variant="primary" loading={submitting} disabled={selected.length === 0} onClick={() => void submit()}>
          {t('ballot.submit')}
        </Button>
      </div>
    </div>
  );
}
