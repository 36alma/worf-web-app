'use client';

import type {ComponentType} from 'react';
import {useEditorContext} from '@/components/groups/minutes/editor/editorContext';
import FileEntityModals from '@/components/groups/minutes/editor/modals/FileEntityModals';
import type {EntityHostProps} from '@/components/groups/minutes/editor/modals/shared';
import TaskEntityModals from '@/components/groups/minutes/editor/modals/TaskEntityModals';
import {GroupPermissionProvider} from '@/components/providers/GroupPermissionContext';
import type {SearchResult} from '@/lib/api/search';
import {normalizeGroupId} from '@/lib/utils/groupId';

export type WindowedResult = Extract<SearchResult, {type: 'task' | 'file'}>;

const HOSTS: Record<WindowedResult['type'], ComponentType<EntityHostProps>> = {
  task: TaskEntityModals,
  file: FileEntityModals
};

/** A task or a file in the window that its own pages show it in, over the search. */
export default function OpenedResult({result, open, onClose}: {result: WindowedResult; open: boolean; onClose: () => void}) {
  const groupId = normalizeGroupId(result.group?.id);
  const ctx = useEditorContext(groupId);
  const Host = HOSTS[result.type];
  return (
    <GroupPermissionProvider groupId={groupId}>
      <Host open={open} ctx={ctx} request={{mode: 'view', ref: {type: result.type, id: result.id, label: result.title}}} onDone={onClose} />
    </GroupPermissionProvider>
  );
}
