'use client';

import {useEffect} from 'react';
import {useUiStore} from '@/lib/store/uiStore';

/** Shows `title` in the breadcrumb in the place of the open item's id. */
export function usePageTitle(title: string) {
  const setPageTitle = useUiStore((state) => state.setPageTitle);
  useEffect(() => {
    setPageTitle(title);
    return () => setPageTitle('');
  }, [title, setPageTitle]);
}
