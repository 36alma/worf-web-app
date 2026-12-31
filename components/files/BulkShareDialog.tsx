'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { bulkShareWithGroup, getShareGroupTargets, type ShareFlags, type ShareTargetGroup } from '@/lib/api/files';
import { translateFileApiError } from '@/lib/i18n/files';
import { FILE_SHARE_FLAGS, limitShareFlags } from '@/lib/permissions/filesGuard';

export interface BulkShareDialogProps {
  open: boolean;
  fileIds: string[];
  onClose: () => void;
  onShared?: () => void;
}

interface BulkTarget {
  id: string;
  name: string;
  rights: ShareFlags;
}

/**
 * The groups that every one of the files can be shared with, to view and download as far as that can be granted for all
 * of them. The bulk endpoint does not check this itself. A group has another id in each answer, so it is told by its name;
 * a name that occurs twice in an answer could mean either group, so it is not offered.
 */
function commonTargets(answers: ShareTargetGroup[][]): BulkTarget[] {
  const [first = [], ...others] = answers;
  const isAmbiguous = (name: string) => answers.some((targets) => targets.filter((target) => target.group_name === name).length > 1);
  return first.flatMap((group) => {
    if (isAmbiguous(group.group_name)) return [];
    let rights: ShareFlags = limitShareFlags(FILE_SHARE_FLAGS, { can_view: true, can_download: true }, group);
    for (const targets of others) {
      const same = targets.find((target) => target.group_name === group.group_name);
      if (!same) return [];
      rights = limitShareFlags(FILE_SHARE_FLAGS, rights, same);
    }
    return Object.values(rights).some(Boolean) ? [{ id: group.group_id, name: group.group_name, rights }] : [];
  });
}

export default function BulkShareDialog({ open, fileIds, onClose, onShared }: BulkShareDialogProps) {
  const t = useTranslations('files');
  const [groups, setGroups] = useState<BulkTarget[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const filesKey = fileIds.join('|');
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSelectedGroupId('');
    setGroups([]);
    setHasFailed(false);
    setIsLoading(true);
    Promise.all(fileIds.map((id) => getShareGroupTargets(id).then((response) => response.data.groups)))
      .then((targets) => { if (!cancelled) setGroups(commonTargets(targets)); })
      .catch((error) => {
        if (cancelled) return;
        setHasFailed(true);
        toast.error(translateFileApiError(t, error, 'errors.default'));
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
    // `fileIds` is a new array in every render of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, filesKey, t]);

  const handleShare = async () => {
    const target = groups.find((group) => group.id === selectedGroupId);
    if (!target) return;
    setIsSharing(true);
    try {
      const response = await bulkShareWithGroup(fileIds, target.id, target.rights);
      const { succeeded, failed } = response.data;
      if (succeeded.length > 0) toast.success(t('bulk.shareSummary', { succeeded: succeeded.length, total: fileIds.length }));
      if (failed.length > 0) toast.error(t('bulk.shareFailedDetail', { items: failed.map((item) => item.file_id).join(', ') }));
      onShared?.();
      onClose();
    } catch (error) {
      toast.error(translateFileApiError(t, error, 'errors.default'));
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Modal open={open} title={t('bulk.share')} onClose={() => (isSharing ? undefined : onClose())}>
      <div className="space-y-3">
        <div>
          <label htmlFor="bulk-share-group-select" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
            {t('share.title')}
          </label>
          <select
            id="bulk-share-group-select"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus-visible:border-border-focus"
            value={selectedGroupId}
            onChange={(event) => setSelectedGroupId(event.target.value)}
            disabled={isLoading || groups.length === 0}
          >
            <option value="">{t('share.selectGroupPlaceholder')}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </select>
          {!isLoading && groups.length === 0 && (
            <p className="mt-2 text-sm text-[var(--text-tertiary)]">{hasFailed ? t('share.loadError') : t('bulk.noShareTargets')}</p>
          )}
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSharing}>{t('upload.cancel')}</Button>
          <Button type="button" variant="primary" loading={isSharing} disabled={!selectedGroupId} onClick={() => void handleShare()}>{t('share.shareButton')}</Button>
        </div>
      </div>
    </Modal>
  );
}
