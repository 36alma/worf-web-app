'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getUserGroups, getGroupMembers } from '@/lib/api/groups';
import { canGrantShareFlags, type ShareFlagSet } from '@/lib/permissions/filesGuard';
import type { ShareTargetUser } from '@/lib/api/files';
import Button from '@/components/ui/Button';
import ListMotion from '@/components/ui/ListMotion';
import { useBusyKeys } from '@/hooks/useBusyKeys';
import { stableKeys } from '@/lib/utils/stableKeys';

export interface ShareUserEntry {
  user_id: string;
  user_name: string;
  can_view: boolean;
  can_download: boolean;
  can_upload?: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_share: boolean;
}

interface SelectableGroup { id: string; name: string; }
interface SelectableMember { id: string; name: string; }

export interface ShareUserTabProps {
  shares: ShareUserEntry[];
  isLoading: boolean;
  myFlags: ShareFlagSet;
  showCanUpload?: boolean;
  /** File share targets (server-computed users + grantable maximum). When set, replaces the group → member pickers. */
  targets?: ShareTargetUser[];
  isSharing: boolean;
  /** Resolves to whether it was shared. */
  onShare: (targetUserId: string, flags: ShareFlagSet) => Promise<boolean>;
  onRevoke: (targetUserId: string) => Promise<void>;
}

const FLAG_KEYS: Array<keyof ShareFlagSet> = ['can_view', 'can_download', 'can_upload', 'can_edit', 'can_delete', 'can_share'];

function readMembers(payload: unknown): SelectableMember[] {
  const source = payload && typeof payload === 'object' && 'data' in (payload as object) ? (payload as {data: unknown}).data : payload;
  const array = Array.isArray(source)
    ? source
    : source && typeof source === 'object'
      ? ['group_users', 'members', 'items', 'rows', 'result'].map((key) => (source as Record<string, unknown>)[key]).find(Array.isArray)
      : null;
  if (!Array.isArray(array)) return [];
  return array
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const id = String(row.user_id ?? row.id ?? '').trim();
      if (!id) return null;
      return { id, name: String(row.username ?? row.user_name ?? row.name ?? id) };
    })
    .filter((v): v is SelectableMember => v !== null);
}

export default function ShareUserTab({ shares, isLoading, myFlags, showCanUpload, targets, isSharing, onShare, onRevoke }: ShareUserTabProps) {
  const t = useTranslations('files');
  const { busyKeys, runBusy } = useBusyKeys();
  const keys = stableKeys(shares, (share) => share.user_name);
  const [groups, setGroups] = useState<SelectableGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [members, setMembers] = useState<SelectableMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [flags, setFlags] = useState<ShareFlagSet>({ can_view: true, can_download: true });

  useEffect(() => {
    if (targets) return;
    getUserGroups().then((response) => {
      const source = (response as {data?: unknown}).data ?? response;
      const array = source && typeof source === 'object' ? (['group_users', 'groups', 'items', 'result'].map((k) => (source as Record<string, unknown>)[k]).find(Array.isArray) as unknown[] | undefined) : undefined;
      setGroups((array ?? []).map((item) => {
        const row = item as Record<string, unknown>;
        return { id: String(row.group_id ?? row.id ?? ''), name: String(row.group_name ?? row.name ?? '') };
      }).filter((g) => g.id));
    }).catch(() => setGroups([]));
  }, [targets]);

  useEffect(() => {
    setSelectedUserId('');
    if (targets) return;
    if (!selectedGroupId) {
      setMembers([]);
      return;
    }
    getGroupMembers(selectedGroupId).then((response) => setMembers(readMembers(response))).catch(() => setMembers([]));
  }, [selectedGroupId, targets]);

  // Encoded ids can differ per call: compare by id and by name, and trust the server's `already_shared` for targets.
  const alreadySharedIds = new Set(shares.map((s) => s.user_id));
  const alreadySharedNames = new Set(shares.map((s) => s.user_name));
  const selectedTarget = targets?.find((target) => target.user_id === selectedUserId);
  const targetOptions = (targets ?? []).filter((target) => !target.already_shared);

  const selectTargetUser = (userId: string) => {
    setSelectedUserId(userId);
    const target = targets?.find((item) => item.user_id === userId);
    if (target) setFlags({ can_view: target.can_view, can_download: target.can_download });
  };

  return (
    <div className="flex flex-col gap-4">
      {targets ? (
        <select value={selectedUserId} onChange={(e) => selectTargetUser(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
          <option value="">{t('share.user.selectUserPlaceholder')}</option>
          {targetOptions.map((target) => (
            <option key={target.user_id} value={target.user_id}>
              {target.full_name ? `${target.full_name} (${target.username})` : target.username}
            </option>
          ))}
        </select>
      ) : (
      <div className="grid grid-cols-2 gap-2">
        <select value={selectedGroupId} onChange={(e) => setSelectedGroupId(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]">
          <option value="">{t('share.user.selectGroupPlaceholder')}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} disabled={!selectedGroupId} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-50">
          <option value="">{t('share.user.selectUserPlaceholder')}</option>
          {members.filter((m) => !alreadySharedIds.has(m.id) && !alreadySharedNames.has(m.name)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      )}

      <div className="flex flex-wrap gap-3">
        {FLAG_KEYS.filter((key) => key !== 'can_upload' || showCanUpload).map((key) => {
          const disabled = !canGrantShareFlags(myFlags, { [key]: true }) || (selectedTarget !== undefined && key !== 'can_upload' && !selectedTarget[key]);
          return (
            <label key={key} className={`flex items-center gap-1.5 text-xs ${disabled ? 'opacity-40' : 'text-[var(--text-secondary)]'}`} title={disabled ? t('share.user.cannotGrant') : undefined}>
              <input
                type="checkbox"
                disabled={disabled}
                checked={flags[key] === true}
                onChange={(e) => setFlags((current) => ({ ...current, [key]: e.target.checked }))}
              />
              {t(`share.user.flags.${key}` as never)}
            </label>
          );
        })}
      </div>

      <Button
        type="button"
        variant="primary"
        loading={isSharing}
        disabled={!selectedUserId}
        onClick={() => void onShare(selectedUserId, flags).then((shared) => {
          if (!shared) return;
          setSelectedUserId('');
          setFlags({ can_view: true, can_download: true });
        })}
      >
        {t('share.shareButton')}
      </Button>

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
                <span className="font-medium text-[var(--text-primary)]">{share.user_name}</span>
                <Button type="button" variant="ghost" size="sm" loading={busyKeys.has(keys[index])} onClick={() => void runBusy([keys[index]], () => onRevoke(share.user_id))}>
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
