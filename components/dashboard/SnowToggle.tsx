'use client';

import dynamic from 'next/dynamic';
import {useTranslations} from 'next-intl';
import toast from 'react-hot-toast';
import {Snowflake} from 'lucide-react';
import {buttonVariants} from '@/components/ui/Button';
import {cn} from '@/lib/utils/cn';
import {useSnow} from './useSnow';

/** Loaded once it is switched on, so the dashboard does not pay for it the rest of the year. */
const Snow = dynamic(() => import('./Snow'), {ssr: false});

/** The snowflake in line with the dashboard's title, in December and January: it switches the snow on and off. */
export default function SnowToggle() {
  const t = useTranslations('dashboard.snow');
  const [snow, setSnow] = useSnow();

  if (snow === 'hidden') return null;
  const on = snow === 'on';

  const handleClick = () => {
    setSnow(!on);
    // Snowballs can be rolled with a mouse only.
    if (!on && window.matchMedia('(any-pointer: fine)').matches) toast(t('hint'), {icon: '⛄', duration: 7000});
  };

  return (
    <>
      <button
        type="button"
        aria-label={t('label')}
        aria-pressed={on}
        title={t(on ? 'turn_off' : 'turn_on')}
        onClick={handleClick}
        className={cn(buttonVariants({variant: 'ghost'}), '-my-1 size-9 shrink-0 px-0 max-md:size-11', on && 'bg-info-bg text-info hover:bg-info-bg hover:text-info')}
      >
        <Snowflake size={18} strokeWidth={1.75} />
      </button>
      {on && <Snow />}
    </>
  );
}
