'use client';

import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowLeft, CheckCircle2, Info, Lock, Pencil, Play, Trash2} from 'lucide-react';
import toast from 'react-hot-toast';

import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import {useGroupMembers} from '@/hooks/useGroupMembers';
import {activatePoll, castVote, closePoll, deletePoll, getPoll} from '@/lib/api/polls';
import {translatePollApiError} from '@/lib/i18n/polls';
import {activationBlocker, areResultsVisible, normalizePoll} from '@/lib/polls/model';
import {useUiStore} from '@/lib/store/uiStore';
import type {Poll} from '@/lib/polls/types';
import PollBallot from './PollBallot';
import PollFormModal from './PollFormModal';
import PollOptionsEditor from './PollOptionsEditor';
import PollResults from './PollResults';
import PollStatusBadge from './PollStatusBadge';

export interface PollDetailClientProps {
  groupId: string;
  pollId: string;
  permissions: {modify: boolean; delete: boolean; vote: boolean};
}

type PendingAction = 'activate' | 'close' | 'delete';

function Notice({icon, children}: {icon: ReactNode; children: ReactNode}) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-secondary)]">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>{children}</span>
    </p>
  );
}

function MetaItem({label, value}: {label: string; value: string}) {
  return (
    <div className="space-y-1">
      <dt className="text-xs uppercase tracking-[0.18em] text-[var(--text-tertiary)]">{label}</dt>
      <dd className="text-sm text-[var(--text-primary)]">{value}</dd>
    </div>
  );
}

export default function PollDetailClient({groupId, pollId, permissions}: PollDetailClientProps) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const router = useRouter();
  const members = useGroupMembers(groupId);
  const [poll, setPoll] = useState<Poll | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [acting, setActing] = useState(false);

  const listHref = `/${locale}/groups/${encodeURIComponent(groupId)}/polls`;

  /** `silent` re-fetches in place (after a vote / an option change) instead of swapping the page for a skeleton. */
  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const {data} = await getPoll({group_id: groupId, poll_id: pollId});
        setPoll(normalizePoll(data));
        setNotFound(false);
      } catch (error) {
        const status = (error as {response?: {status?: number}})?.response?.status;
        if (status === 404 || status === 403) setNotFound(true);
        else toast.error(translatePollApiError(t, error));
      } finally {
        setLoading(false);
      }
    },
    [groupId, pollId, t]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // The breadcrumb shows the question instead of the poll id.
  const setPageTitle = useUiStore((state) => state.setPageTitle);
  const question = poll?.question ?? '';
  useEffect(() => {
    setPageTitle(question);
    return () => setPageTitle('');
  }, [question, setPageTitle]);

  const runAction = async () => {
    const action = pending;
    setPending(null);
    if (!action || !poll) return;
    setActing(true);
    try {
      const ids = {group_id: groupId, poll_id: poll.id};
      if (action === 'activate') {
        await activatePoll(ids);
        toast.success(t('toasts.activated'));
      } else if (action === 'close') {
        await closePoll(ids);
        toast.success(t('toasts.closed'));
      } else {
        await deletePoll(ids);
        toast.success(t('toasts.deleted'));
        router.push(listHref);
        return;
      }
      await load(true);
    } catch (error) {
      toast.error(translatePollApiError(t, error));
      void load(true);
    } finally {
      setActing(false);
    }
  };

  const vote = async (optionIds: string[]) => {
    if (!poll) return;
    try {
      await castVote({group_id: groupId, poll_id: poll.id, option_ids: optionIds});
      toast.success(t('toasts.voted'));
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    }
    // Also after a refusal: "already voted" / "no longer active" should show up as the page's state.
    await load(true);
  };

  if (loading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (notFound || !poll) {
    return (
      <section className="space-y-4">
        <Link href={listHref} className="inline-flex items-center gap-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" /> {t('detail.back')}
        </Link>
        <EmptyState compact={false}>{t('detail.not_found')}</EmptyState>
      </section>
    );
  }

  const blocker = activationBlocker(poll);
  const blockerText = blocker === 'min_options' || blocker === 'max_choices' ? t(`blocker.${blocker}`) : '';
  const resultsVisible = areResultsVisible(poll);
  const canVote = poll.status === 'ACTIVE' && permissions.vote && !poll.hasVoted;
  const creator = poll.createdBy ? members.find((member) => member.user_id === poll.createdBy) : undefined;
  const formatDate = (iso: string) => (iso ? new Date(iso).toLocaleString(locale) : '');

  const confirmCopy: Record<PendingAction, {title: string; message: string; confirm: string}> = {
    activate: {title: t('confirm.activate_title'), message: t('confirm.activate_message'), confirm: t('confirm.activate_confirm')},
    close: {title: t('confirm.close_title'), message: t('confirm.close_message'), confirm: t('confirm.close_confirm')},
    delete: {title: t('confirm.delete_title'), message: t('confirm.delete_message'), confirm: t('confirm.delete_confirm')}
  };

  return (
    <section className="space-y-6">
      <Link href={listHref} className="inline-flex items-center gap-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4" /> {t('detail.back')}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h1 className="break-words text-xl font-semibold text-[var(--text-primary)]">{poll.question}</h1>
          <PollStatusBadge status={poll.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          {permissions.modify && poll.status !== 'CLOSED' && (
            <Button variant="secondary" startIcon={<Pencil className="h-4 w-4" />} disabled={acting} onClick={() => setEditOpen(true)}>
              {t('actions.edit')}
            </Button>
          )}
          {permissions.modify && poll.status === 'DRAFT' && (
            <Button
              variant="primary"
              startIcon={<Play className="h-4 w-4" />}
              disabled={acting || blocker !== null}
              title={blockerText || undefined}
              onClick={() => setPending('activate')}
            >
              {t('actions.activate')}
            </Button>
          )}
          {permissions.modify && poll.status === 'ACTIVE' && (
            <Button variant="primary" startIcon={<Lock className="h-4 w-4" />} disabled={acting} onClick={() => setPending('close')}>
              {t('actions.close')}
            </Button>
          )}
          {permissions.delete && (
            <Button variant="danger" startIcon={<Trash2 className="h-4 w-4" />} disabled={acting} onClick={() => setPending('delete')}>
              {t('actions.delete')}
            </Button>
          )}
        </div>
      </div>

      <dl className="grid gap-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetaItem label={t('detail.created_at')} value={formatDate(poll.createdAt)} />
        {poll.closedAt ? (
          <MetaItem label={t('detail.closed_at')} value={formatDate(poll.closedAt)} />
        ) : (
          creator && <MetaItem label={t('detail.created_by')} value={creator.full_name || creator.username} />
        )}
        <MetaItem
          label={t('detail.mode')}
          value={
            !poll.allowMultiple
              ? t('detail.single_choice')
              : poll.maxChoices !== null
                ? t('detail.multiple_choice_max', {max: poll.maxChoices})
                : t('detail.multiple_choice')
          }
        />
        <MetaItem
          label={t('detail.visibility')}
          value={t(
            `detail.visibility_${poll.isAnonymous ? 'anonymous' : 'named'}_${poll.showResultsBeforeClose ? 'early' : 'after_close'}`
          )}
        />
      </dl>

      {poll.status === 'DRAFT' && (
        <>
          <Notice icon={<Info className="h-4 w-4" />}>{t('ballot.draft_notice')}</Notice>
          {permissions.modify && blockerText && <Notice icon={<Info className="h-4 w-4" />}>{blockerText}</Notice>}
          <PollOptionsEditor
            groupId={groupId}
            pollId={poll.id}
            options={poll.options}
            editable={permissions.modify}
            onChanged={() => void load(true)}
          />
        </>
      )}

      {poll.status === 'ACTIVE' && (
        <>
          {canVote ? (
            <section className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t('ballot.title')}</h2>
              <PollBallot
                allowMultiple={poll.allowMultiple}
                maxChoices={poll.maxChoices}
                options={poll.options}
                onSubmit={vote}
              />
            </section>
          ) : poll.hasVoted ? (
            <Notice icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}>{t('ballot.already_voted')}</Notice>
          ) : (
            !permissions.vote && <Notice icon={<Info className="h-4 w-4" />}>{t('ballot.no_permission')}</Notice>
          )}
        </>
      )}

      {poll.status !== 'DRAFT' &&
        (resultsVisible ? (
          <PollResults poll={poll} members={members} />
        ) : (
          <>
            <Notice icon={<Info className="h-4 w-4" />}>{t('results.hidden')}</Notice>
            {/* The ballot already lists the options; otherwise show them read-only. */}
            {!canVote && (
              <PollOptionsEditor groupId={groupId} pollId={poll.id} options={poll.options} editable={false} onChanged={() => undefined} />
            )}
          </>
        ))}

      <PollFormModal
        open={editOpen}
        groupId={groupId}
        poll={poll}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void load(true);
        }}
      />

      <ConfirmDialog
        open={pending !== null}
        title={pending ? confirmCopy[pending].title : ''}
        message={pending ? confirmCopy[pending].message : ''}
        cancelLabel={t('confirm.cancel')}
        confirmLabel={pending ? confirmCopy[pending].confirm : ''}
        onCancel={() => setPending(null)}
        onConfirm={() => void runAction()}
      />
    </section>
  );
}
