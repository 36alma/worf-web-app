'use client';

import {forwardRef, useImperativeHandle, useLayoutEffect, useRef, type InputHTMLAttributes} from 'react';
import {cn} from '@/lib/utils/cn';

export interface MarkedInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** The current value in runs; the `bad` ones get a red background. */
  parts: {text: string; bad: boolean}[];
}

/**
 * A text input that can mark parts of its own value. An input cannot style its
 * text in pieces, so the same text lies behind it, invisible except for the
 * background of the marks. Both layers need the same font, padding and border.
 */
const MarkedInput = forwardRef<HTMLInputElement, MarkedInputProps>(({parts, className, onScroll, ...props}, ref) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  const followScroll = () => {
    if (inputRef.current && textRef.current) textRef.current.style.transform = `translateX(${-inputRef.current.scrollLeft}px)`;
  };
  useLayoutEffect(followScroll, [parts]);

  return (
    <div className="relative rounded-lg bg-[var(--bg-surface)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center border border-transparent px-3 py-2 text-sm text-transparent">
        <div className="min-w-0 flex-1 overflow-hidden">
          <div ref={textRef} className="w-max whitespace-pre">
            {parts.map(({text, bad}, index) =>
              bad ? (
                <mark key={index} className="rounded-[2px] bg-danger/50 text-transparent">
                  {text}
                </mark>
              ) : (
                <span key={index}>{text}</span>
              )
            )}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        {...props}
        onScroll={(event) => {
          followScroll();
          onScroll?.(event);
        }}
        className={cn(
          'relative block w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus-visible:border-border-focus disabled:opacity-50',
          className
        )}
      />
    </div>
  );
});
MarkedInput.displayName = 'MarkedInput';

export default MarkedInput;
