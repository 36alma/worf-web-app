'use client';

import {ChevronRight, LogOut, Menu, Plug, Sparkles, UserCircle} from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import NotificationBell from '@/components/layout/NotificationBell';
import SearchLauncher from '@/components/search/SearchLauncher';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/DropdownMenu';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {Fragment, useCallback, useMemo} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {logout} from '@/lib/api/auth';
import {buildCrumbs} from '@/lib/navigation/breadcrumb';
import {usePermissionStore} from '@/lib/store/permissionStore';
import {useUiStore} from '@/lib/store/uiStore';
import {useAuthStore} from '@/lib/store/authStore';

export interface HeaderProps {
  className?: string;
}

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
  const t = useTranslations();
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

  const crumbs = useMemo(
    () => buildCrumbs(pathname, {groupName: selectedGroupName, pageTitle, t: (key) => t(key as never)}),
    [pathname, selectedGroupName, pageTitle, t]
  );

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
        {[{label: navT('dashboard'), href: `/${locale}/dashboard`}, ...crumbs].map(({label, href}, index) => (
          <Fragment key={href}>
            {index > 0 && <ChevronRight size={14} strokeWidth={1.75} className="breadcrumb-sep" />}
            {href === pathname ? (
              <span className="breadcrumb-current" aria-current="page" title={label}>
                {shortenTitle(label)}
              </span>
            ) : (
              <Link href={href} className="hover:text-[var(--text-primary)]" title={label}>
                {shortenTitle(label)}
              </Link>
            )}
          </Fragment>
        ))}
      </nav>

      <div className="topbar-spacer" />

      <SearchLauncher />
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
