'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Link2, Share2, Users } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useReloadable } from '@/hooks/useReloadable';
import {
  listGroupShares, shareWithGroup, revokeGroupShare,
  listUserShares, shareWithUser, revokeUserShare,
  getShareGroupTargets, getShareUserTargets,
  type ShareTargetGroup, type ShareTargetUser,
} from '@/lib/api/files';
import {
  listFolderGroupShares, shareFolderWithGroup, revokeFolderGroupShare,
  listFolderUserShares, shareFolderWithUser, revokeFolderUserShare,
} from '@/lib/api/folders';
import { getUserGroups } from '@/lib/api/groups';
import { translateFileApiError } from '@/lib/i18n/files';
import { translateFolderApiError } from '@/lib/i18n/folders';
import type { ShareFlagSet } from '@/lib/permissions/filesGuard';
import ShareGroupTab, { type SelectableGroup, type ShareGroupEntry } from './ShareGroupTab';
import ShareUserTab, { type ShareUserEntry } from './ShareUserTab';
import SharePublicLinkTab from './SharePublicLinkTab';

export interface ShareModalProps {
  open: boolean;
  kind: 'file' | 'folder';
  entityId: string;
  isOwner: boolean;
  onClose: () => void;
}

interface LoadedShares {
  groupShares: ShareGroupEntry[];
  userShares: ShareUserEntry[];
  userGroups: SelectableGroup[];
  // File-only: server-computed share targets. Stays undefined (→ legacy pickers) if the endpoints are unavailable.
  groupTargets?: ShareTargetGroup[];
  userTargets?: ShareTargetUser[];
}

const NO_SHARES: LoadedShares = { groupShares: [], userShares: [], userGroups: [] };

const readGroups = (response: unknown): SelectableGroup[] => {
  const source = (response as {data?: unknown}).data ?? response;
  const array = source && typeof source === 'object' ? (['group_users', 'groups', 'items', 'result'].map((k) => (source as Record<string, unknown>)[k]).find(Array.isArray) as unknown[] | undefined) : undefined;
  return (array ?? []).map((item) => {
    const row = item as Record<string, unknown>;
    return { id: String(row.group_id ?? row.id ?? ''), name: String(row.group_name ?? row.name ?? '') };
  }).filter((g) => g.id);
};

export default function ShareModal({ open, kind, entityId, isOwner, onClose }: ShareModalProps) {
  const t = useTranslations('files');
  const tf = useTranslations('folders');

  return (
    <Modal open={open} title={kind === 'file' ? t('share.modalTitle') : tf('share.modalTitle')} onClose={onClose}>
      <ShareTabs kind={kind} entityId={entityId} isOwner={isOwner} />
    </Modal>
  );
}

/** Only there while the window is open, so every opening starts from what the server says. */
function ShareTabs({ kind, entityId, isOwner }: Pick<ShareModalProps, 'kind' | 'entityId' | 'isOwner'>) {
  const t = useTranslations('files');
  const tf = useTranslations('folders');
  const [activeTab, setActiveTab] = useState('users');
  const [isSharing, setIsSharing] = useState(false);

  const translateError = useCallback((error: unknown) => (kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default')), [kind, t, tf]);

  const load = useCallback(async (): Promise<LoadedShares> => {
    try {
      const [groupTargets, userTargets, groupShares, userShares, userGroups] = await Promise.all([
        kind === 'file' ? getShareGroupTargets(entityId).then((response) => response.data.groups, () => undefined) : undefined,
        kind === 'file' ? getShareUserTargets(entityId).then((response) => response.data.users, () => undefined) : undefined,
        (kind === 'file' ? listGroupShares(entityId) : listFolderGroupShares(entityId)).then((response) => response.data.groups),
        (kind === 'file' ? listUserShares(entityId) : listFolderUserShares(entityId)).then((response) => response.data.users),
        getUserGroups().then(readGroups),
      ]);
      return { groupTargets, userTargets, groupShares, userShares, userGroups };
    } catch (error) {
      toast.error(translateError(error));
      throw error;
    }
  }, [kind, entityId, translateError]);
  const { data, isInitialLoading, reload } = useReloadable(load, `${kind}|${entityId}`);
  const { groupShares, userShares, userGroups, groupTargets, userTargets } = data ?? NO_SHARES;

  const myFlags: ShareFlagSet = isOwner
    ? { can_view: true, can_download: true, can_upload: true, can_edit: true, can_delete: true, can_share: true }
    : { can_view: true, can_download: true };

  /** Whether it was shared: a failed attempt keeps the choices in the form. */
  const share = async (request: () => Promise<unknown>): Promise<boolean> => {
    setIsSharing(true);
    try {
      await request();
      toast.success(kind === 'file' ? t('toasts.shareSuccess') : tf('toasts.shareSuccess'));
      await reload();
      return true;
    } catch (error) {
      toast.error(translateError(error));
      return false;
    } finally {
      setIsSharing(false);
    }
  };

  const revoke = async (request: () => Promise<unknown>) => {
    try {
      await request();
      toast.success(kind === 'file' ? t('toasts.revokeSuccess') : tf('toasts.revokeSuccess'));
    } catch (error) {
      toast.error(translateError(error));
    }
    // Also after an error: the share may already be gone (404) or the list stale, so no dead row is left behind.
    await reload();
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab}>
      <TabsList variant="underline" className="mb-4 flex-wrap">
        {[
          { value: 'users', label: t('share.tabs.users'), icon: Share2 },
          { value: 'groups', label: t('share.tabs.groups'), icon: Users },
          ...(kind === 'file' ? [{ value: 'link', label: t('share.tabs.link'), icon: Link2 }] : []),
        ].map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="max-sm:flex-1 max-sm:justify-center max-sm:gap-1 max-sm:px-1">
            <Icon size={16} /> {label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="users" className="mt-0">
        <ShareUserTab
          shares={userShares}
          isLoading={isInitialLoading}
          myFlags={myFlags}
          showCanUpload={kind === 'folder'}
          targets={userTargets}
          isSharing={isSharing}
          onShare={(userId, flags) => share(() => (kind === 'file' ? shareWithUser(entityId, userId, flags) : shareFolderWithUser(entityId, userId, flags)))}
          onRevoke={(userId) => revoke(() => (kind === 'file' ? revokeUserShare(entityId, userId) : revokeFolderUserShare(entityId, userId)))}
        />
      </TabsContent>

      <TabsContent value="groups" className="mt-0">
        <ShareGroupTab
          shares={groupShares}
          userGroups={userGroups}
          isLoading={isInitialLoading}
          showCanUpload={kind === 'folder'}
          myFlags={myFlags}
          targets={groupTargets}
          isSharing={isSharing}
          onShare={(groupId, canUpload, flags) => share(() => (kind === 'file' ? shareWithGroup(entityId, groupId, flags) : shareFolderWithGroup(entityId, groupId, { can_upload: canUpload })))}
          onRevoke={(groupId) => revoke(() => (kind === 'file' ? revokeGroupShare(entityId, groupId) : revokeFolderGroupShare(entityId, groupId)))}
        />
      </TabsContent>

      {kind === 'file' && (
        <TabsContent value="link" className="mt-0">
          <SharePublicLinkTab fileId={entityId} isOwner={isOwner} />
        </TabsContent>
      )}
    </Tabs>
  );
}
