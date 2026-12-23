'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Folder, Star, Trash2, Users } from 'lucide-react';

const ITEMS = [
  { key: 'root', href: '', icon: Folder },
  { key: 'starred', href: '/starred', icon: Star },
  { key: 'sharedWithMe', href: '/shared-with-me', icon: Users },
  { key: 'trash', href: '/trash', icon: Trash2 },
] as const;

export default function FilesSubNav() {
  const t = useTranslations('files');
  const locale = useLocale();
  const pathname = usePathname();
  const base = `/${locale}/files`;

  return (
    <nav className="grid grid-cols-4 gap-1 border-b border-[var(--border-subtle)] pb-2 sm:flex">
      {ITEMS.map(({ key, href, icon: Icon }) => {
        const target = `${base}${href}`;
        const active = href === '' ? pathname === base : pathname.startsWith(target);
        return (
          <Link
            key={key}
            href={target}
            className={`flex flex-col items-center gap-1 rounded-[var(--radius-md)] px-1 py-2 text-center text-xs leading-tight sm:flex-row sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm ${
              active ? 'bg-[var(--accent-subtle)] text-[var(--accent)] font-medium' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon strokeWidth={1.75} className="size-[18px] shrink-0 sm:size-[15px]" />
            {t(`subnav.${key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
