/** One step of the breadcrumb, after the link to the dashboard. */
export interface Crumb {
  label: string;
  href: string;
}

interface CrumbNames {
  /** Name of the open group; empty while it is not known. */
  groupName: string;
  /** Title of the open minutes or poll; empty while it is loading. */
  pageTitle: string;
  t: (key: string) => string;
}

/** Texts of the address parts. `parent/part` is for a part that means something else elsewhere. */
const LABELS: Record<string, string> = {
  groups: 'nav.groups',
  tasks: 'nav.tasks',
  minutes: 'nav.minutes',
  'minutes/new': 'group_minutes.list.create',
  'minutes/import': 'group_minutes.import.title',
  polls: 'nav.polls',
  calendar: 'nav.calendar',
  posts: 'nav.posts',
  'posts/new': 'posts.createPost',
  edit: 'posts.edit.pageTitle',
  files: 'nav.files',
  starred: 'files.subnav.starred',
  shared: 'files.subnav.sharedWithMe',
  'shared-with-me': 'files.subnav.sharedWithMe',
  trash: 'files.subnav.trash',
  members: 'group_detail.tabs.members',
  role: 'group_detail.tabs.roles',
  roles: 'group_detail.tabs.roles',
  permissions: 'nav.permissions',
  admin: 'nav.admin',
  'admin/users': 'admin.sections.users',
  'admin/roles': 'admin.sections.roles',
  'admin/storage': 'admin.sections.storage',
  'admin/oauth': 'admin.sections.oauth',
  profile: 'nav.profile',
  'profile/notifications': 'profile.notifications.nav_title',
  'profile/mcp': 'profile.mcp.nav_title',
  'profile/mcp-servers': 'nav.mcp_servers'
};

const UNKNOWN = '…';

/**
 * The steps from the dashboard to the page at `pathname` (which starts with the locale). An id is never shown: the name of
 * the thing stands in its place, or nothing where the page itself tells it (folders, groups under Admin).
 */
export function buildCrumbs(pathname: string, {groupName, pageTitle, t}: CrumbNames): Crumb[] {
  const [locale, ...parts] = pathname.split('/').filter(Boolean);
  const inGroup = parts[0] === 'groups' && parts.length > 1;

  const labelOf = (part: string, index: number): string => {
    const parent = parts[index - 1] ?? '';
    // Every page of a group belongs to the group; "Groups" stands before its name only on the group's own page.
    if (index === 0 && inGroup && parts.length > 2) return '';
    if (index === 1 && inGroup) return groupName || UNKNOWN;
    const key = LABELS[`${parent}/${part}`] ?? LABELS[part];
    if (key) return t(key);
    if (parent === 'minutes' || parent === 'polls') return pageTitle || UNKNOWN;
    if (parent === 'posts') return t('posts.detail.title');
    return '';
  };

  return parts.flatMap((part, index) => {
    const label = labelOf(part, index);
    return label ? [{label, href: '/' + [locale, ...parts.slice(0, index + 1)].join('/')}] : [];
  });
}
