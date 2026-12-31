import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLingering } from '@/hooks/useLingering';
import { shareAction } from './entryActions';
import type { ActionMenuItem } from './EntryActionsMenu';
import type { FsEntry } from './entryTypes';
import ShareModal from './ShareModal';

/** The share window for the lists with a short menu of their own, and the menu item that opens it. */
export function useShareDialog() {
  const t = useTranslations('files');
  const [target, setTarget] = useState<FsEntry | null>(null);
  const shown = useLingering(target);

  return {
    shareItems: (entry: FsEntry): ActionMenuItem[] => shareAction(entry, t('share.modalTitle'), setTarget),
    shareDialog: shown && (
      <ShareModal open={target !== null} kind={shown.kind} entityId={shown.id} isOwner={shown.is_owner} onClose={() => setTarget(null)} />
    ),
  };
}
