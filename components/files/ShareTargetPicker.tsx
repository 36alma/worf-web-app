'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/ui/Button';
import { FILE_SHARE_FLAGS, limitShareFlags, type FileShareFlags } from '@/lib/permissions/filesGuard';
import { stableKeys } from '@/lib/utils/stableKeys';

export interface ShareTargetOption {
  /** Different in every response, so it is only ever sent back, never compared. */
  id: string;
  /** Tells the same target apart from the others across responses, unlike `id`. */
  identity: string;
  label: string;
  alreadyShared: boolean;
  /** The most that can be granted to this target, as computed by the server. */
  grantable: FileShareFlags;
}

export interface ShareTargetPickerProps {
  id: string;
  label: string;
  placeholder: string;
  options: ShareTargetOption[];
  isLoading: boolean;
  isSharing: boolean;
  /** Resolves to whether it was shared. */
  onShare: (targetId: string, flags: FileShareFlags) => Promise<boolean>;
}

const DEFAULT_FLAGS: Partial<FileShareFlags> = { can_view: true, can_download: true };

/** Picks who a file is shared with, and with which of the rights the server says can be granted to them. */
export default function ShareTargetPicker({ id, label, placeholder, options, isLoading, isSharing, onShare }: ShareTargetPickerProps) {
  const t = useTranslations('files');
  const keys = stableKeys(options, (option) => option.identity);
  const [selectedKey, setSelectedKey] = useState('');
  const [wantedFlags, setWantedFlags] = useState(DEFAULT_FLAGS);

  if (isLoading) return <div className="h-9 w-full animate-pulse rounded-lg bg-[var(--bg-elevated)]" />;
  if (options.length === 0) return <p className="text-sm text-[var(--text-tertiary)]">{t('share.noTargets')}</p>;

  const selected = options.find((option, index) => keys[index] === selectedKey && !option.alreadyShared);
  const flags = selected && limitShareFlags(wantedFlags, selected.grantable);

  const select = (key: string) => {
    setSelectedKey(key);
    setWantedFlags(DEFAULT_FLAGS);
  };

  const share = async () => {
    if (selected && flags && (await onShare(selected.id, flags))) select('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">{label}</label>
          <select
            id={id}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus-visible:border-border-focus"
            value={selected ? selectedKey : ''}
            onChange={(event) => select(event.target.value)}
          >
            <option value="">{placeholder}</option>
            {options.map((option, index) => (
              <option key={keys[index]} value={keys[index]} disabled={option.alreadyShared}>
                {option.alreadyShared ? t('share.alreadyShared', { name: option.label }) : option.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" variant="primary" loading={isSharing} disabled={!flags || !Object.values(flags).some(Boolean)} onClick={() => void share()}>
          {t('share.shareButton')}
        </Button>
      </div>

      {selected && flags && (
        <div className="flex flex-wrap gap-3">
          {FILE_SHARE_FLAGS.map((key) => {
            const disabled = !selected.grantable[key];
            return (
              <label key={key} className={`flex items-center gap-1.5 text-xs ${disabled ? 'opacity-40' : 'text-[var(--text-secondary)]'}`} title={disabled ? t('share.user.cannotGrant') : undefined}>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={flags[key]}
                  onChange={(event) => setWantedFlags((current) => ({ ...current, [key]: event.target.checked }))}
                />
                {t(`share.user.flags.${key}`)}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
