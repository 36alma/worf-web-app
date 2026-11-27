'use client';

import {useTranslations} from 'next-intl';
import {translatePollStatus} from '@/lib/i18n/polls';
import type {PollStatus} from '@/lib/polls/types';

const STATUS_CLASSES: Record<PollStatus, string> = {
  DRAFT: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/50 dark:text-zinc-300',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300',
  CLOSED: 'bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-500'
};

export default function PollStatusBadge({status}: {status: PollStatus}) {
  const t = useTranslations('polls');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASSES[status]}`}
    >
      {translatePollStatus(t, status)}
    </span>
  );
}
