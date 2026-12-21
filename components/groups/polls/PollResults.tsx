'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {ChevronDown, ChevronUp} from 'lucide-react';

import Button from '@/components/ui/Button';
import PollChart from './PollChart';
import {voteCount, voteShare} from '@/lib/polls/model';
import type {Poll, PollVote} from '@/lib/polls/types';
import type {GroupUser} from '@/components/groups/tasks/types';

export interface PollResultsProps {
  poll: Pick<Poll, 'question' | 'options' | 'totalVoters' | 'isAnonymous' | 'allowMultiple'>;
  /** The group's members, to name the voters of a named poll. */
  members: GroupUser[];
}

function VoterList({votes, members}: {votes: PollVote[]; members: GroupUser[]}) {
  const t = useTranslations('polls');
  const nameOf = (vote: PollVote) => {
    if (vote.isUserDeleted) return t('results.deleted_user');
    if (vote.name) return vote.name;
    const member = vote.userId ? members.find((user) => user.user_id === vote.userId) : undefined;
    return member ? member.full_name || member.username : t('results.unknown_user');
  };

  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {votes.map((vote, index) => (
        <li
          key={vote.id || index}
          className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-xs text-[var(--text-secondary)]"
        >
          {nameOf(vote)}
        </li>
      ))}
    </ul>
  );
}

/**
 * The tally — only rendered when the server sends it (see `areResultsVisible`). Shares are of the participants,
 * so with multiple choice the bars add up to more than 100%.
 */
export default function PollResults({poll, members}: PollResultsProps) {
  const t = useTranslations('polls');
  const [openOptionId, setOpenOptionId] = useState<string | null>(null);
  const totalVoters = poll.totalVoters ?? 0;
  const leading = Math.max(0, ...poll.options.map(voteCount));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t('results.title')}</h2>
        <span className="text-sm text-[var(--text-secondary)]">{t('results.voters', {count: totalVoters})}</span>
      </div>

      {totalVoters === 0 && <p className="text-sm text-[var(--text-tertiary)]">{t('results.no_votes')}</p>}

      <ul className="space-y-3">
        {poll.options.map((option) => {
          const count = voteCount(option);
          const share = voteShare(option, poll.totalVoters);
          const canList = !poll.isAnonymous && count > 0;
          const open = openOptionId === option.id;
          return (
            <li key={option.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 break-words text-[var(--text-primary)]">{option.text}</span>
                <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                  {t('results.votes', {count})} · {share}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]" aria-hidden>
                <div
                  className={`h-full rounded-full transition-[width] ${
                    count > 0 && count === leading ? 'bg-[var(--primary)]' : 'bg-[var(--text-tertiary)]'
                  }`}
                  style={{width: `${share}%`}}
                />
              </div>
              {canList && (
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-expanded={open}
                    endIcon={open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    onClick={() => setOpenOptionId(open ? null : option.id)}
                  >
                    {open ? t('results.hide_voters') : t('results.show_voters')}
                  </Button>
                  {open && <VoterList votes={option.votes} members={members} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {poll.isAnonymous && <p className="text-xs text-[var(--text-tertiary)]">{t('results.anonymous_note')}</p>}

      <PollChart poll={poll} />
    </section>
  );
}
