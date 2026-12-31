'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/ui/Button';
import ListMotion from '@/components/ui/ListMotion';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import type { ShareFlagKey } from '@/lib/permissions/filesGuard';
import { formatUploadedAt } from '@/lib/utils/formatFiles';
import { stableKeys } from '@/lib/utils/stableKeys';
import ShareTargetPicker, { type ShareTargetPickerProps } from './ShareTargetPicker';

export interface ShareEntry {
  /** Different in every response, so it is only ever sent back, never compared. */
  id: string;
  name: string;
  expirationDate: string | null;
}

export interface ShareTargetsTabProps<K extends ShareFlagKey> extends ShareTargetPickerProps<K> {
  /** `null` when they could not be loaded. */
  shares: ShareEntry[] | null;
  sharedWithLabel: string;
}

/** Shares with groups, or with people: a picker for a new one, and those there are. */
export default function ShareTargetsTab<K extends ShareFlagKey>({ shares, sharedWithLabel, ...picker }: ShareTargetsTabProps<K>) {
  const t = useTranslations('files');
  const { busyKeys, runBusy } = useBusyKeys();
  const { isLoading, onRevoke } = picker;
  const entries = shares ?? [];
  const keys = stableKeys(entries, (share) => share.name);

  return (
    <div className="flex flex-col gap-4">
      <ShareTargetPicker {...picker} />

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{sharedWithLabel}</p>
        {isLoading ? (
          <div className="h-6 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
        ) : (
          <ListMotion
            as="ul"
            ids={keys}
            className="space-y-2"
            whenEmpty={<p className="motion-fade-in text-sm text-[var(--text-tertiary)]">{shares ? t('share.noShares') : t('share.loadError')}</p>}
          >
            {entries.map((share, index) => (
              <li key={keys[index]} data-motion-id={keys[index]} data-busy={busyKeys.has(keys[index]) || undefined} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)]">{share.name}</p>
                  {share.expirationDate && (
                    <p className="text-xs text-[var(--text-tertiary)]">{t('sharedWithMe.sourceExpires', { date: formatUploadedAt(share.expirationDate) })}</p>
                  )}
                </div>
                <Button type="button" variant="ghost" size="sm" loading={busyKeys.has(keys[index])} onClick={() => void runBusy([keys[index]], () => onRevoke(share.id))}>
                  {t('share.revokeButton')}
                </Button>
              </li>
            ))}
          </ListMotion>
        )}
      </div>
    </div>
  );
}
