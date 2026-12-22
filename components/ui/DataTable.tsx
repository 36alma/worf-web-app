import * as ScrollArea from '@radix-ui/react-scroll-area';
import * as Tooltip from '@radix-ui/react-tooltip';
import {ArrowUpDown, MoreHorizontal, Table2} from 'lucide-react';
import {Fragment} from 'react';
import type {ReactElement, ReactNode} from 'react';
import ListMotion from './ListMotion';
import {stableKeys} from '@/lib/utils/stableKeys';

export interface Column<T> {
  key: string;
  label: string;
  render?: (value: unknown, row: T) => ReactNode;
  /** Extra classes for the column's header and body cells — e.g. its width or wrapping. */
  className?: string;
}

export interface DataTableProps<T extends object> {
  columns: Column<T>[];
  rows: T[];
  /** What stays the same about a row in every response (see `stableKeys`). Without it, changes are not animated. */
  rowKey?: (row: T) => string;
  /** What decides which rows are listed (see `ListMotion`). */
  scope?: string;
  /** Whether an action is running on the row: it is dimmed and takes no clicks. */
  isRowBusy?: (row: T) => boolean;
  /** Whether the rows are about to be replaced, e.g. by the results of another filter. */
  isReloading?: boolean;
  /** Custom content rendered inside an empty tbody — replaces the default "No data" row. */
  emptyState?: ReactNode;
  /** Shown in place of the whole table when there are no rows. */
  whenEmpty?: ReactNode;
  /** Wraps each rendered <tr> (e.g. in a right-click context menu). Defaults to rendering the <tr> as-is. */
  rowWrapper?: (row: T, tr: ReactElement<Record<string, unknown>>) => ReactNode;
  /** Renders the row's menu in the trailing "⋯" column, replacing the placeholder button. */
  rowActions?: (row: T) => ReactNode;
  /** Tooltip of the trailing column header. */
  actionsLabel?: string;
}

const NO_KEYS: string[] = [];

export default function DataTable<T extends object>({
  columns,
  rows,
  rowKey,
  scope,
  isRowBusy,
  isReloading,
  emptyState,
  whenEmpty,
  rowWrapper,
  rowActions,
  actionsLabel = 'Actions'
}: DataTableProps<T>) {
  const keys = rowKey ? stableKeys(rows, rowKey) : NO_KEYS;
  return (
    <Tooltip.Provider delayDuration={170}>
      {/* 0.5px subtle border — background already separates the surface */}
      <ListMotion
        ids={keys}
        scope={scope}
        whenEmpty={rows.length === 0 ? whenEmpty : undefined}
        aria-busy={isReloading}
        className="overflow-hidden rounded-[var(--radius-lg)] border-[0.5px] border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <ScrollArea.Root>
          <ScrollArea.Viewport className="w-full">
            <table className="min-w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                <tr className="h-[var(--table-header-height)] border-b border-[var(--border-subtle)]">
                  {columns.map((column) => (
                    <th
                      key={String(column.key)}
                      scope="col"
                      /* group — so the sort icon can react to th hover */
                      className={`group px-4 text-xs font-medium text-[var(--text-tertiary)] ${column.className ?? ''}`}
                    >
                      <span className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-secondary)]">
                        {/* Sort icon: invisible by default, fades in on column hover */}
                        <ArrowUpDown
                          size={13}
                          strokeWidth={1.75}
                          className="opacity-0 transition-opacity duration-150 group-hover:opacity-60"
                        />
                        {column.label}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="w-10 px-2 text-[var(--text-tertiary)]">
                    <Tooltip.Root>
                      {/* Phones have no hover to show the tooltip, and there the dots would look like one more menu. */}
                      <Tooltip.Trigger className="max-md:hidden">
                        <MoreHorizontal size={14} strokeWidth={1.75} />
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content className="dropdown-content rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]">
                          {actionsLabel}
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 1} className="px-4 py-10 text-center">
                      {emptyState ?? (
                        <span className="inline-flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
                          <Table2 size={16} strokeWidth={1.75} />
                          No data
                        </span>
                      )}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => {
                    const key = keys[index] ?? index;
                    /* h-12 = 48px minimum row height */
                    const tr = (
                      <tr
                        key={key}
                        data-motion-id={keys[index]}
                        data-busy={isRowBusy?.(row) || undefined}
                        className="table-row h-12 border-b border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                      >
                        {columns.map((column) => (
                          <td key={String(column.key)} className={`px-4 py-3 text-[var(--text-primary)] ${column.className ?? ''}`}>
                            {column.render ? column.render((row as Record<string, unknown>)[column.key], row) : String((row as Record<string, unknown>)[column.key] ?? '-')}
                          </td>
                        ))}
                        <td className="px-2 text-[var(--text-secondary)]">
                          {rowActions ? (
                            rowActions(row)
                          ) : (
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                            >
                              <MoreHorizontal size={14} strokeWidth={1.75} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                    return rowWrapper ? <Fragment key={key}>{rowWrapper(row, tr)}</Fragment> : tr;
                  })
                )}
              </tbody>
            </table>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="horizontal" className="flex h-2 touch-none p-0.5">
            <ScrollArea.Thumb className="relative flex-1 rounded-full bg-[var(--border-hover)]" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      </ListMotion>
    </Tooltip.Provider>
  );
}
