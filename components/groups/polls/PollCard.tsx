'use client';

import {useLocale, useTranslations} from 'next-intl';
import Link from 'next/link';
import {EyeOff, ListChecks} from 'lucide-react';
import PollStatusBadge from './PollStatusBadge';
import type {PollSummary} from '@/lib/polls/types';

export interface PollCardProps {
  groupId: string;
  poll: PollSummary;
  /** The card's key in the list around it (see `ListMotion`). */
  motionId: string;
}

export default function PollCard({groupId, poll, motionId}: PollCardProps) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const createdAt = poll.createdAt ? new Date(poll.createdAt).toLocaleDateString(locale) : '';

  return (
    <Link
      href={`/${locale}/groups/${encodeURIComponent(groupId)}/polls/${encodeURIComponent(poll.id)}`}
      data-motion-id={motionId}
      className={`flex items-center justify-between gap-3 rounded-xl border bg-[var(--bg-surface)] px-4 py-3 transition-colors hover:bg-[var(--bg-hover)] ${
        poll.status === 'ACTIVE' ? 'border-[var(--accent)]/40' : 'border-[var(--border-default)]'
      }`}
    >
      <div className="min-w-0 space-y-1">
        <div className="truncate font-medium text-[var(--text-primary)]">{poll.question}</div>
        <div className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--text-secondary)]">
          {createdAt && <span>{createdAt}</span>}
          <span>· {t('list.option_count', {count: poll.optionCount})}</span>
          {poll.allowMultiple && (
            <span className="inline-flex items-center gap-1">
              · <ListChecks className="h-3.5 w-3.5" /> {t('list.multiple')}
            </span>
          )}
          {poll.isAnonymous && (
            <span className="inline-flex items-center gap-1">
              · <EyeOff className="h-3.5 w-3.5" /> {t('list.anonymous')}
            </span>
          )}
        </div>
      </div>
      <div className="shrink-0">
        <PollStatusBadge status={poll.status} />
      </div>
    </Link>
  );
}
