'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Link2, Share2, Users } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useReloadable } from '@/hooks/useReloadable';
import {
  listGroupShares, shareWithGroup, revokeGroupShare,
  listUserShares, shareWithUser, revokeUserShare,
  getShareGroupTargets, getShareUserTargets,
  type ShareExpiration,
} from '@/lib/api/files';
import {
  listFolderGroupShares, shareFolderWithGroup, revokeFolderGroupShare,
  listFolderUserShares, shareFolderWithUser, revokeFolderUserShare,
  getFolderShareGroupTargets, getFolderShareUserTargets,
} from '@/lib/api/folders';
import { translateFileApiError } from '@/lib/i18n/files';
import { translateFolderApiError } from '@/lib/i18n/folders';
import { FILE_SHARE_FLAGS, FOLDER_SHARE_FLAGS, type ShareFlagKey } from '@/lib/permissions/filesGuard';
import type { ShareTargetOption } from './ShareTargetPicker';
import ShareTargetsTab, { type ShareEntry } from './ShareTargetsTab';
import SharePublicLinkTab from './SharePublicLinkTab';

export interface ShareModalProps {
  open: boolean;
  kind: 'file' | 'folder';
  entityId: string;
  isOwner: boolean;
  onClose: () => void;
}

type GroupTarget<K extends ShareFlagKey> = Record<K, boolean> & { group_id: string; group_name: string; already_shared: boolean };
type UserTarget<K extends ShareFlagKey> = Record<K, boolean> & { user_id: string; username: string; full_name: string | null; already_shared: boolean };

/** What sharing a file and sharing a folder have in common. */
interface ShareApi<K extends ShareFlagKey> {
  flagKeys: readonly K[];
  groupTargets: (id: string) => Promise<{ data: { groups: GroupTarget<K>[] } }>;
  userTargets: (id: string) => Promise<{ data: { users: UserTarget<K>[] } }>;
  groupShares: (id: string) => Promise<{ data: { groups: { group_id: string; group_name: string; expiration_date: string | null }[] } }>;
  userShares: (id: string) => Promise<{ data: { users: { user_id: string; user_name: string; expiration_date: string | null }[] } }>;
  shareWithGroup: (id: string, groupId: string, rights: Record<K, boolean> & ShareExpiration) => Promise<unknown>;
  shareWithUser: (id: string, userId: string, rights: Record<K, boolean> & ShareExpiration) => Promise<unknown>;
  revokeGroup: (id: string, groupId: string) => Promise<unknown>;
  revokeUser: (id: string, userId: string) => Promise<unknown>;
}

const FILE_API: ShareApi<(typeof FILE_SHARE_FLAGS)[number]> = {
  flagKeys: FILE_SHARE_FLAGS,
  groupTargets: getShareGroupTargets,
  userTargets: getShareUserTargets,
  groupShares: listGroupShares,
  userShares: listUserShares,
  shareWithGroup,
  shareWithUser,
  revokeGroup: revokeGroupShare,
  revokeUser: revokeUserShare,
};

const FOLDER_API: ShareApi<ShareFlagKey> = {
  flagKeys: FOLDER_SHARE_FLAGS,
  groupTargets: getFolderShareGroupTargets,
  userTargets: getFolderShareUserTargets,
  groupShares: listFolderGroupShares,
  userShares: listFolderUserShares,
  shareWithGroup: shareFolderWithGroup,
  shareWithUser: shareFolderWithUser,
  revokeGroup: revokeFolderGroupShare,
  revokeUser: revokeFolderUserShare,
};

interface LoadedShares<K extends ShareFlagKey> {
  groupTargets: ShareTargetOption<K>[];
  userTargets: ShareTargetOption<K>[];
  /** `null` when they could not be loaded. The targets still tell who has a share, so that is no reason to give up. */
  groupShares: ShareEntry[] | null;
  userShares: ShareEntry[] | null;
  /** The caller is not the owner and has no `can_share` on it. */
  isForbidden?: boolean;
}

const NO_SHARES = { groupTargets: [], userTargets: [], groupShares: [], userShares: [] };

/** A 403 can also mean that the token lacks a scope, which says nothing about this file. */
const isRefused = (error: unknown) => {
  const { response, isInsufficientScope } = error as { response?: { status?: number }; isInsufficientScope?: boolean };
  return response?.status === 403 && !isInsufficientScope;
};

async function loadShares<K extends ShareFlagKey>(api: ShareApi<K>, id: string): Promise<LoadedShares<K>> {
  const [groupTargets, userTargets, groupShares, userShares] = await Promise.all([
    api.groupTargets(id),
    api.userTargets(id),
    api.groupShares(id).catch(() => null),
    api.userShares(id).catch(() => null),
  ]);
  return {
    groupTargets: groupTargets.data.groups.map((group) => ({
      id: group.group_id,
      identity: group.group_name,
      label: group.group_name,
      alreadyShared: group.already_shared,
      grantable: group,
    })),
    userTargets: userTargets.data.users.map((user) => ({
      id: user.user_id,
      identity: user.username,
      label: user.full_name ? `${user.full_name} (${user.username})` : user.username,
      alreadyShared: user.already_shared,
      grantable: user,
    })),
    groupShares: groupShares && groupShares.data.groups.map((share) => ({ id: share.group_id, name: share.group_name, expirationDate: share.expiration_date })),
    userShares: userShares && userShares.data.users.map((share) => ({ id: share.user_id, name: share.user_name, expirationDate: share.expiration_date })),
  };
}

export default function ShareModal({ open, kind, entityId, isOwner, onClose }: ShareModalProps) {
  const t = useTranslations('files');
  const tf = useTranslations('folders');

  return (
    <Modal open={open} title={kind === 'file' ? t('share.modalTitle') : tf('share.modalTitle')} onClose={onClose}>
      {kind === 'file' ? (
        <ShareTabs kind="file" api={FILE_API} entityId={entityId} isOwner={isOwner} />
      ) : (
        <ShareTabs kind="folder" api={FOLDER_API} entityId={entityId} isOwner={isOwner} />
      )}
    </Modal>
  );
}

/** Only there while the window is open, so every opening starts from what the server says. */
function ShareTabs<K extends ShareFlagKey>({ kind, api, entityId, isOwner }: Pick<ShareModalProps, 'kind' | 'entityId' | 'isOwner'> & { api: ShareApi<K> }) {
  const t = useTranslations('files');
  const tf = useTranslations('folders');
  const [activeTab, setActiveTab] = useState('users');

  const translateError = useCallback((error: unknown) => (kind === 'file' ? translateFileApiError(t, error, 'errors.default') : translateFolderApiError(tf, error, 'errors.default')), [kind, t, tf]);

  const load = useCallback(async (): Promise<LoadedShares<K>> => {
    try {
      return await loadShares(api, entityId);
    } catch (error) {
      if (isRefused(error)) return { ...NO_SHARES, isForbidden: true };
      toast.error(translateError(error));
      throw error;
    }
  }, [api, entityId, translateError]);
  const { data, isInitialLoading, reload } = useReloadable(load, `${kind}|${entityId}`);
  const { groupShares, userShares, groupTargets, userTargets, isForbidden }: LoadedShares<K> = data ?? NO_SHARES;

  /** Whether it was shared: a failed attempt keeps the choices in the form. */
  const share = async (request: Promise<unknown>): Promise<boolean> => {
    try {
      await request;
      toast.success(kind === 'file' ? t('toasts.shareSuccess') : tf('toasts.shareSuccess'));
      await reload();
      return true;
    } catch (error) {
      toast.error(translateError(error));
      // Someone else may have shared it meanwhile, or the rights changed. The pickers keep the choice across a reload.
      await reload();
      return false;
    }
  };

  const revoke = async (request: Promise<unknown>) => {
    try {
      await request;
      toast.success(kind === 'file' ? t('toasts.revokeSuccess') : tf('toasts.revokeSuccess'));
    } catch (error) {
      toast.error(translateError(error));
    }
    // Also after an error: the share may already be gone (404) or the list stale, so no dead row is left behind.
    await reload();
  };

  if (isForbidden) return <p className="text-sm text-[var(--text-secondary)]">{kind === 'file' ? t('share.notAllowed') : tf('share.notAllowed')}</p>;
  if (!data && !isInitialLoading) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-[var(--text-secondary)]">{t('share.loadError')}</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => void reload()}>{t('share.retry')}</Button>
      </div>
    );
  }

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
        <ShareTargetsTab
          id="share-user-target"
          label={t('share.tabs.users')}
          placeholder={t('share.user.selectUserPlaceholder')}
          // People come from the groups, so without any of those that is what is missing.
          emptyText={groupTargets.length === 0 ? t('share.noGroupTargets') : t('share.noUserTargets')}
          sharedWithLabel={t('share.user.sharedWith')}
          flagKeys={api.flagKeys}
          options={userTargets}
          shares={userShares}
          isLoading={isInitialLoading}
          onShare={(userId, rights) => share(api.shareWithUser(entityId, userId, rights))}
          onRevoke={(userId) => revoke(api.revokeUser(entityId, userId))}
        />
      </TabsContent>

      <TabsContent value="groups" className="mt-0">
        <ShareTargetsTab
          id="share-group-target"
          label={t('share.title')}
          placeholder={t('share.selectGroupPlaceholder')}
          emptyText={t('share.noGroupTargets')}
          sharedWithLabel={t('share.sharedWith')}
          flagKeys={api.flagKeys}
          options={groupTargets}
          shares={groupShares}
          isLoading={isInitialLoading}
          onShare={(groupId, rights) => share(api.shareWithGroup(entityId, groupId, rights))}
          onRevoke={(groupId) => revoke(api.revokeGroup(entityId, groupId))}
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
