'use client';

import {ChevronRight, LogOut, Menu, Plug, Sparkles, UserCircle} from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import NotificationBell from '@/components/layout/NotificationBell';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/DropdownMenu';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useCallback, useMemo} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {logout} from '@/lib/api/auth';
import {type NavKey} from '@/lib/permissions/access';
import {usePermissionStore} from '@/lib/store/permissionStore';
import {useUiStore} from '@/lib/store/uiStore';
import {useAuthStore} from '@/lib/store/authStore';

export interface HeaderProps {
  className?: string;
}

const navKeys: NavKey[] = ['dashboard', 'groups', 'tasks', 'polls', 'calendar', 'posts', 'roles', 'permissions', 'admin', 'profile'];

const BREADCRUMB_TITLE_MAX = 30;

const shortenTitle = (title: string) =>
  title.length > BREADCRUMB_TITLE_MAX ? `${title.slice(0, BREADCRUMB_TITLE_MAX).trimEnd()}...` : title;

export default function Header({className}: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const navT = useTranslations('nav');
  const commonT = useTranslations('common');
  const authT = useTranslations('auth');
  const postsT = useTranslations('posts');
  const {user, logout: resetAuth} = useAuthStore();
  const {clearPermissions} = usePermissionStore();
  const {toggleSidebar, selectedGroupName, pageTitle} = useUiStore();

  const handleLogout = useCallback(async () => {
    try {
      await logout();
    } catch {
      // Best-effort logout: continue local cleanup and redirect even if upstream logout fails.
    }
    clearPermissions();
    resetAuth();
    router.push(`/${locale}/auth/login`);
    router.refresh();
  }, [clearPermissions, resetAuth, locale, router]);

  const breadcrumb = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean).slice(1);
    const current = segments.at(-1) ?? 'dashboard';
    const parent = segments.at(-2) ?? '';
    const grandparent = segments.at(-3) ?? '';

    let parentLabel = parent === 'posts' ? postsT('title') : navKeys.find((key) => key === parent) ? navT(parent as NavKey) : '';
    const parentHref = '/' + [locale, ...segments.slice(0, -1)].join('/');

    let currentLabel = navKeys.find((key) => key === current) ? navT(current as NavKey) : current;
    
    // If we are at /groups/[groupId], display the group name instead of the raw ID
    if (parent === 'groups') {
      currentLabel = selectedGroupName || current;
    }
    
    // If we are at /groups/[groupId]/[subRoute], display the group name as the parent instead of the raw ID
    if (grandparent === 'groups') {
      parentLabel = selectedGroupName || parent;
    }

    if (current === 'new' && parent === 'posts') currentLabel = postsT('createPost');
    if (current === 'edit') currentLabel = postsT('edit.pageTitle');
    if (parent === 'posts' && current !== 'new' && current !== 'edit') currentLabel = postsT('detail.title');
    if (current === 'mcp-servers' && parent === 'profile') currentLabel = navT('mcp_servers');
    // /groups/[groupId]/polls/[pollId]: the poll's question instead of the raw ID ("…" while it loads)
    if (parent === 'polls') currentLabel = pageTitle ? shortenTitle(pageTitle) : '…';

    return {parentLabel, currentLabel, parentHref};
  }, [locale, pathname, navT, postsT, selectedGroupName, pageTitle]);

  return (
    <header className={`topbar ${className ?? ''}`}>
      <button type="button" onClick={toggleSidebar} className="topbar-hamburger" aria-label="Open menu">
        <Menu size={20} strokeWidth={1.75} />
      </button>

      <Link href={`/${locale}/dashboard`} className="topbar-logo" aria-label="WORF home">
        <Sparkles size={20} strokeWidth={1.75} />
        <span className="topbar-logo-text">{commonT('app_name')}</span>
      </Link>

      <nav className="topbar-breadcrumb" aria-label="Breadcrumb">
        <Link href={`/${locale}/dashboard`} className="hover:text-[var(--text-primary)]">
          {navT('dashboard')}
        </Link>
        {breadcrumb.parentLabel ? (
          <>
            <ChevronRight size={14} strokeWidth={1.75} className="breadcrumb-sep" />
            <Link href={breadcrumb.parentHref} className="hover:text-[var(--text-primary)]">
              {breadcrumb.parentLabel}
            </Link>
          </>
        ) : null}
        <ChevronRight size={14} strokeWidth={1.75} className="breadcrumb-sep" />
        <span className="breadcrumb-current">{breadcrumb.currentLabel}</span>
      </nav>

      <div className="topbar-spacer" />

      <NotificationBell />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Profile menu"
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <Avatar
              src={user?.avatar}
              name={user?.fullname ?? user?.username ?? 'User'}
              size="md"
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/${locale}/profile`}>
              <UserCircle size={16} strokeWidth={1.75} />
              {navT('profile')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/${locale}/profile/mcp-servers`}>
              <Plug size={16} strokeWidth={1.75} />
              {navT('mcp_servers')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="danger" onClick={handleLogout}>
            <LogOut size={16} strokeWidth={1.75} />
            {authT('logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
