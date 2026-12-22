'use client';

import {useEffect, useRef, type ReactNode} from 'react';
import {prefersReducedMotion} from '@/lib/motion/reducedMotion';
import {cn} from '@/lib/utils/cn';

export interface PopOnChangeProps {
  value: string | number | boolean;
  className?: string;
  children: ReactNode;
}

/** A counter or an icon that gives a short pop when its `value` changes, but not when it first appears. */
export default function PopOnChange({value, className, children}: PopOnChangeProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shownValue = useRef(value);

  useEffect(() => {
    if (shownValue.current === value) return;
    shownValue.current = value;
    if (prefersReducedMotion()) return;
    ref.current?.animate?.([{transform: 'none'}, {transform: 'scale(1.3)', offset: 0.4}, {transform: 'none'}], {duration: 260, easing: 'ease-out'});
  }, [value]);

  return (
    <span ref={ref} className={cn('inline-flex', className)}>
      {children}
    </span>
  );
}
