'use client';

import Link from 'next/link';
import {useLocale, useTranslations} from 'next-intl';
import {ArrowRight} from 'lucide-react';
import AvatarGroup from '@/components/ui/AvatarGroup';
import {useGroupDescription} from '@/hooks/useGroupDescription';
import {useGroupMembers} from '@/hooks/useGroupMembers';
import type {UserGroupSummary} from '@/lib/utils/userGroups';

export interface GroupCardProps {
  group: UserGroupSummary;
  /** Whether the description may be asked for when the list did not have it. */
  loadsDescription: boolean;
  /** The card's key in the list around it (see `ListMotion`). */
  motionId: string;
}

/** One group of the user, opening its page. The description and the members arrive on their own and may be missing. */
export default function GroupCard({group, loadsDescription, motionId}: GroupCardProps) {
  const t = useTranslations('groups');
  const locale = useLocale();
  const description = useGroupDescription(group, loadsDescription);
  const members = useGroupMembers(group.id);

  return (
    <Link
      href={`/${locale}/groups/${encodeURIComponent(group.id)}`}
      data-motion-id={motionId}
      className="group flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4 transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-base font-medium text-accent"
        >
          {group.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 break-words text-sm font-medium text-fg" title={group.name}>
            {group.name}
          </h2>
          {/* Two lines are kept free, so that the card does not grow when the description arrives. */}
          <p className="mt-1 line-clamp-2 min-h-10 break-words text-[13px] leading-5 text-fg-secondary">{description}</p>
        </div>
        <ArrowRight
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="mt-0.5 shrink-0 text-fg-muted transition-colors group-hover:text-fg"
        />
      </div>
      <div className="mt-auto flex min-h-6 items-center justify-between gap-3">
        {members.length > 0 && (
          <>
            <AvatarGroup users={members.map((member) => ({name: member.full_name}))} className="motion-fade-in -space-x-1" />
            <span className="motion-fade-in shrink-0 text-caption text-fg-muted">{t('member_count', {count: members.length})}</span>
          </>
        )}
      </div>
    </Link>
  );
}
