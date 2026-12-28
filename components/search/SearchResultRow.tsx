'use client';

import {useLocale, useTranslations} from 'next-intl';
import FileTypeIcon from '@/components/files/FileTypeIcon';
import MinutesArchivedBadge from '@/components/groups/minutes/MinutesArchivedBadge';
import MinutesStatusBadge from '@/components/groups/minutes/MinutesStatusBadge';
import type {MinutesStatus} from '@/components/groups/minutes/types';
import {StatusPill} from '@/components/groups/tasks/TaskBadges';
import Badge from '@/components/ui/Badge';
import type {SearchResult} from '@/lib/api/search';
import {getDateLocale} from '@/lib/utils/calendarHelpers';
import {formatFileSize} from '@/lib/utils/formatFiles';
import HighlightedText from './HighlightedText';
import {TYPE_META} from './typeMeta';

function ResultStatus({result}: {result: SearchResult}) {
  const t = useTranslations('search');
  const postsT = useTranslations('posts.status');

  if (result.type === 'task') {
    return (
      <>
        {result.extra.is_archived && <Badge>{t('archived')}</Badge>}
        <StatusPill status={result.extra.status} />
      </>
    );
  }
  if (result.type === 'minutes') {
    return (
      <>
        {result.extra.is_archived && <MinutesArchivedBadge />}
        <MinutesStatusBadge status={result.extra.status as MinutesStatus} />
      </>
    );
  }
  if (result.type === 'post') {
    const status = result.extra.status.toLowerCase();
    if (status === 'published') return null;
    return <Badge>{postsT.has(status as never) ? postsT(status as never) : status}</Badge>;
  }
  return null;
}

/** One item found: its title, where it is, and the part of its text that matched. */
export default function SearchResultRow({result}: {result: SearchResult}) {
  const t = useTranslations('search');
  const navT = useTranslations('nav');
  const locale = useLocale();
  const {icon: Icon, navKey} = TYPE_META[result.type];

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(getDateLocale(locale), {year: 'numeric', month: 'short', day: 'numeric'}).format(date);
  };

  const details = [
    result.type === 'task' && result.extra.issue_key,
    result.type !== 'group' && result.group?.name,
    result.type === 'post' && result.extra.is_global && t('global_post'),
    result.type === 'minutes' && t('meeting_date', {date: formatDate(result.extra.meeting_date)}),
    result.type === 'file' && result.extra.size_bytes !== null && formatFileSize(result.extra.size_bytes),
    result.matched_in === 'comment' && t('matched_in.comment'),
    result.matched_in === 'agenda' && t('matched_in.agenda'),
    t('updated', {date: formatDate(result.updated_at)})
  ].filter(Boolean);

  return (
    <>
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-secondary"
        role="img"
        aria-label={navT(navKey)}
        title={navT(navKey)}
      >
        {result.type === 'file' ? <FileTypeIcon mimeType={result.extra.mime_type} size={18} className="" /> : <Icon size={18} strokeWidth={1.75} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-1 md:flex-row md:items-start md:justify-between md:gap-3">
          <p className="line-clamp-2 min-w-0 text-sm font-medium text-fg [overflow-wrap:anywhere]">
            <HighlightedText text={result.title} ranges={result.highlights.title} />
          </p>
          <span className="flex shrink-0 flex-wrap items-center gap-1.5 empty:hidden">
            <ResultStatus result={result} />
          </span>
        </div>
        {result.snippet && (
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-fg-secondary [overflow-wrap:anywhere]">
            <HighlightedText text={result.snippet} ranges={result.highlights.snippet} />
          </p>
        )}
        <p className="mt-0.5 text-xs text-fg-muted [overflow-wrap:anywhere]">{details.join(' · ')}</p>
      </div>
    </>
  );
}
