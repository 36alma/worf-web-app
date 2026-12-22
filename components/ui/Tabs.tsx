'use client';

import {createContext, useContext, type ComponentPropsWithoutRef} from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import {useTabSlide} from '@/hooks/useTabSlide';
import {cn} from '@/lib/utils/cn';

/** `pill`: a switch between views or filters. `underline`: the parts of a page or a window. */
type TabsVariant = 'pill' | 'underline';

const VariantContext = createContext<TabsVariant>('pill');

const LIST: Record<TabsVariant, string> = {
  // The tabs are as tall as the bar allows, and scroll inside it when they do not fit: nothing hangs out of it.
  pill: 'inline-flex min-h-11 max-w-full items-stretch gap-1 overflow-x-auto rounded-lg border border-border bg-surface-2 px-1 py-[3px] [scrollbar-width:none] sm:min-h-9',
  underline: 'flex border-b border-border-subtle'
};

/** The mark of the selected tab is its `::before`, under the texts: `useTabSlide` moves it from tab to tab. */
const TRIGGER: Record<TabsVariant, string> = {
  pill: 'min-h-0 justify-center rounded-md px-3 py-1 font-medium hover:text-fg data-[state=active]:text-fg before:inset-0 before:rounded-md data-[state=active]:before:bg-surface-1',
  underline:
    '-mb-px border-b-2 border-transparent px-4 py-2.5 font-semibold focus-visible:ring-inset data-[state=active]:text-accent data-[state=inactive]:hover:bg-surface-hover data-[state=inactive]:hover:text-fg before:inset-x-0 before:-bottom-0.5 before:h-0.5 data-[state=active]:before:bg-accent'
};

const Tabs = TabsPrimitive.Root;

interface TabsListProps extends ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  variant?: TabsVariant;
  /** Set to `false` for a custom-styled tab list whose own mark should not slide (e.g. `GroupTabsContainer`'s left-border style). */
  indicator?: boolean;
}

function TabsList({variant = 'pill', indicator = true, className, ...props}: TabsListProps) {
  const listRef = useTabSlide<HTMLDivElement>(!indicator);
  return (
    <VariantContext.Provider value={variant}>
      <TabsPrimitive.List ref={listRef} className={cn('isolate text-fg-secondary', LIST[variant], className)} {...props} />
    </VariantContext.Provider>
  );
}

function TabsTrigger({className, ...props}: ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'relative inline-flex items-center gap-2 whitespace-nowrap text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:pointer-events-none disabled:opacity-50',
        'before:absolute before:-z-10 before:origin-top-left',
        TRIGGER[useContext(VariantContext)],
        className
      )}
      {...props}
    />
  );
}

function TabsContent({className, ...props}: ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn('motion-fade-in mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50', className)}
      {...props}
    />
  );
}

export {Tabs, TabsList, TabsTrigger, TabsContent};
