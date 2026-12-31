'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/ui/Button';
import ListMotion from '@/components/ui/ListMotion';
import { Switch } from '@/components/ui/Switch';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { stableKeys } from '@/lib/utils/stableKeys';
import { canGrantShareFlags, type ShareFlagSet } from '@/lib/permissions/filesGuard';
import type { ShareTargetGroup } from '@/lib/api/files';
import ShareTargetPicker from './ShareTargetPicker';

export interface ShareGroupEntry {
  group_id: string;
  group_name: string;
}

export interface SelectableGroup {
  id: string;
  name: string;
}

export interface ShareGroupTabProps {
  shares: ShareGroupEntry[];
  userGroups: SelectableGroup[];
  isLoading: boolean;
  showCanUpload?: boolean;
  /** Sharer's own effective flags, used to disable the "allow upload" toggle when they don't hold `can_upload` themselves (no escalation, mirrors `ShareUserTab`). */
  myFlags: ShareFlagSet;
  /** File share targets (server-computed grantable maximum per group). When set, replaces `userGroups` and shows per-flag toggles. */
  targets?: ShareTargetGroup[];
  isSharing: boolean;
  /** Resolves to whether it was shared. */
  onShare: (groupId: string, canUpload: boolean, flags?: ShareFlagSet) => Promise<boolean>;
  onRevoke: (groupId: string) => Promise<void>;
}

export default function ShareGroupTab({ shares, userGroups, isLoading, showCanUpload, myFlags, targets, isSharing, onShare, onRevoke }: ShareGroupTabProps) {
  const t = useTranslations('files');
  const { busyKeys, runBusy } = useBusyKeys();
  const keys = stableKeys(shares, (share) => share.group_name);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [canUpload, setCanUpload] = useState(false);
  const canGrantUpload = canGrantShareFlags(myFlags, { can_upload: true });
  // Encoded group ids differ per call for the same group, so never compare them as strings: use the group name.
  const options = userGroups.filter((group) => !shares.some((share) => share.group_name === group.name));

  return (
    <div className="flex flex-col gap-4">
      {targets ? (
        <ShareTargetPicker
          id="share-group-target"
          label={t('share.title')}
          placeholder={t('share.selectGroupPlaceholder')}
          options={targets.map((target) => ({ id: target.group_id, identity: target.group_name, label: target.group_name, alreadyShared: target.already_shared, grantable: target }))}
          isLoading={isLoading}
          isSharing={isSharing}
          onShare={(groupId, flags) => onShare(groupId, false, flags)}
        />
      ) : (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="share-group-select" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
              {t('share.title')}
            </label>
            <select
              id="share-group-select"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus-visible:border-border-focus"
              value={selectedGroupId}
              onChange={(event) => setSelectedGroupId(event.target.value)}
            >
              <option value="">{t('share.selectGroupPlaceholder')}</option>
              {options.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </div>
          <Button type="button" variant="primary" loading={isSharing} disabled={!selectedGroupId} onClick={() => void onShare(selectedGroupId, canUpload).then((shared) => shared && setSelectedGroupId(''))}>
            {t('share.shareButton')}
          </Button>
        </div>
      )}

      {showCanUpload && (
        <label className={`flex items-center gap-2 text-sm ${canGrantUpload ? 'text-[var(--text-secondary)]' : 'opacity-40'}`} title={canGrantUpload ? undefined : t('share.user.cannotGrant')}>
          <Switch checked={canUpload} onCheckedChange={setCanUpload} disabled={!canGrantUpload} />
          {t('share.canUpload')}
        </label>
      )}

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{t('share.sharedWith')}</p>
        {isLoading ? (
          <div className="h-6 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />
        ) : (
          <ListMotion
            as="ul"
            ids={keys}
            className="space-y-2"
            whenEmpty={<p className="motion-fade-in text-sm text-[var(--text-tertiary)]">{t('share.noShares')}</p>}
          >
            {shares.map((share, index) => (
              <li key={keys[index]} data-motion-id={keys[index]} data-busy={busyKeys.has(keys[index]) || undefined} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm">
                <span className="font-medium text-[var(--text-primary)]">{share.group_name}</span>
                <Button type="button" variant="ghost" size="sm" loading={busyKeys.has(keys[index])} onClick={() => void runBusy([keys[index]], () => onRevoke(share.group_id))}>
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
