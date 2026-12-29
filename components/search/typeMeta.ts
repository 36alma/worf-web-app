import {ClipboardList, FolderOpen, ScrollText, StickyNote, Users, type LucideIcon} from 'lucide-react';
import type {SearchType} from '@/lib/api/search';

/** Each type under the icon and the name (in `nav`) that it has in the sidebar. */
export const TYPE_META = {
  task: {icon: ClipboardList, navKey: 'tasks'},
  post: {icon: StickyNote, navKey: 'posts'},
  minutes: {icon: ScrollText, navKey: 'minutes'},
  file: {icon: FolderOpen, navKey: 'files'},
  group: {icon: Users, navKey: 'groups'}
} as const satisfies Record<SearchType, {icon: LucideIcon; navKey: string}>;
