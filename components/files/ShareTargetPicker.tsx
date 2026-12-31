'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/ui/Button';
import type { ShareExpiration } from '@/lib/api/files';
import { limitShareFlags, type ShareFlagKey } from '@/lib/permissions/filesGuard';
import { stableKeys } from '@/lib/utils/stableKeys';
import { browserTimeZone, localInputToIso } from '@/lib/utils/zonedTime';

export interface ShareTargetOption<K extends ShareFlagKey> {
  /** Different in every response, so it is only ever sent back, never compared. */
  id: string;
  /** Tells the same target apart from the others across responses, unlike `id`. */
  identity: string;
  label: string;
  /** Also when that share has expired. It has to be revoked before there can be another one. */
  alreadyShared: boolean;
  /** The most that can be granted to this target, as computed by the server. */
  grantable: Record<K, boolean>;
}

export interface ShareTargetPickerProps<K extends ShareFlagKey> {
  id: string;
  label: string;
  placeholder: string;
  /** Shown in place of the picker when there is no one to pick. */
  emptyText: string;
  /** The flags that this kind of share has. */
  flagKeys: readonly K[];
  options: ShareTargetOption<K>[];
  isLoading: boolean;
  /** Resolves to whether it was shared. */
  onShare: (targetId: string, rights: Record<K, boolean> & ShareExpiration) => Promise<boolean>;
  onRevoke: (targetId: string) => Promise<void>;
}

const DEFAULT_FLAGS: Partial<Record<ShareFlagKey, boolean>> = { can_view: true, can_download: true };
const FIELD_CLASS = 'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus-visible:border-border-focus';
const LABEL_CLASS = 'mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]';

/** Picks who something is shared with, and with which of the rights the server says can be granted to them. */
export default function ShareTargetPicker<K extends ShareFlagKey>({ id, label, placeholder, emptyText, flagKeys, options, isLoading, onShare, onRevoke }: ShareTargetPickerProps<K>) {
  const t = useTranslations('files');
  const keys = stableKeys(options, (option) => option.identity);
  const [selectedKey, setSelectedKey] = useState('');
  const [wantedFlags, setWantedFlags] = useState(DEFAULT_FLAGS);
  const [expiresAt, setExpiresAt] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  if (isLoading) return <div className="h-9 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />;
  if (options.length === 0) return <p className="text-sm text-[var(--text-tertiary)]">{emptyText}</p>;

  const selected = options.find((_, index) => keys[index] === selectedKey);
  const flags = selected && !selected.alreadyShared ? limitShareFlags(flagKeys, wantedFlags, selected.grantable) : undefined;

  const select = (key: string) => {
    setSelectedKey(key);
    setWantedFlags(DEFAULT_FLAGS);
    setExpiresAt('');
  };

  const submit = async () => {
    if (!selected) return;
    setIsBusy(true);
    try {
      if (!flags) await onRevoke(selected.id);
      else if (await onShare(selected.id, { ...flags, ...(expiresAt && { expiration_date: localInputToIso(expiresAt, browserTimeZone()) }) })) select('');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className={LABEL_CLASS}>{label}</label>
          <select id={id} className={FIELD_CLASS} value={selected ? selectedKey : ''} disabled={isBusy} onChange={(event) => select(event.target.value)}>
            <option value="">{placeholder}</option>
            {options.map((option, index) => (
              <option key={keys[index]} value={keys[index]}>
                {option.alreadyShared ? t('share.alreadyShared', { name: option.label }) : option.label}
              </option>
            ))}
          </select>
        </div>
        {selected?.alreadyShared ? (
          <Button type="button" variant="secondary" loading={isBusy} onClick={() => void submit()}>{t('share.revokeButton')}</Button>
        ) : (
          <Button type="button" variant="primary" loading={isBusy} disabled={!flags || !Object.values(flags).some(Boolean)} onClick={() => void submit()}>
            {t('share.shareButton')}
          </Button>
        )}
      </div>

      {selected && flags && (
        <>
          <div className="flex flex-wrap gap-3">
            {flagKeys.map((key) => {
              const disabled = !selected.grantable[key];
              return (
                <label key={key} className={`flex items-center gap-1.5 text-xs ${disabled ? 'opacity-40' : 'text-[var(--text-secondary)]'}`} title={disabled ? t('share.user.cannotGrant') : undefined}>
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={flags[key]}
                    onChange={(event) => setWantedFlags((current) => ({ ...current, [key]: event.target.checked }))}
                  />
                  {t(`share.user.flags.${key as ShareFlagKey}`)}
                </label>
              );
            })}
          </div>
          <div>
            <label htmlFor={`${id}-expires`} className={LABEL_CLASS}>{t('share.link.expiresAt')}</label>
            <input id={`${id}-expires`} type="datetime-local" className={FIELD_CLASS} value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
          </div>
        </>
      )}
    </div>
  );
}
