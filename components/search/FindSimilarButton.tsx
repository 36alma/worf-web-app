'use client';

import {useTranslations} from 'next-intl';
import {ScanSearch} from 'lucide-react';
import Button from '@/components/ui/Button';
import type {SimilarSource} from '@/lib/search/request';
import {useSearchStore} from '@/lib/store/searchStore';

/** Lists in the search window what is similar to an item, for pages where the item has no menu. */
export default function FindSimilarButton({type, id, title}: SimilarSource) {
  const t = useTranslations('search');
  const openSimilar = useSearchStore((state) => state.openSimilar);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-label={t('find_similar')}
      title={t('find_similar')}
      startIcon={<ScanSearch className="h-4 w-4" />}
      onClick={() => openSimilar({type, id, title})}
      className="max-sm:gap-0 max-sm:px-2"
    >
      <span className="max-sm:hidden">{t('find_similar')}</span>
    </Button>
  );
}
