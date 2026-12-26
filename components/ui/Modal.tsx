import * as Dialog from '@radix-ui/react-dialog';
import {X} from 'lucide-react';
import {ReactNode} from 'react';
import {focusWindow} from '@/lib/utils/focusWindow';
import Frozen from './Frozen';

export interface ModalProps {
  open: boolean;
  title: string;
  /** Optional badge shown next to the title (e.g. member count). */
  badge?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Optional fixed bar under the scrolling content (e.g. the action buttons). */
  footer?: ReactNode;
}

export default function Modal({open, title, badge, onClose, children, footer}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={focusWindow}
          className="dialog-content fixed inset-0 z-50 m-auto flex h-fit max-h-[92dvh] w-[min(92vw,720px)] flex-col overflow-hidden rounded-[var(--radius-lg)] border-[0.5px] border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl focus:outline-none"
        >
          <Frozen open={open}>
            <div className="mb-0 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-4 md:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <Dialog.Title className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {title}
                </Dialog.Title>
                {badge != null && (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-tertiary)]">
                    {badge}
                  </span>
                )}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-tertiary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-[max(16px,env(safe-area-inset-bottom))] md:px-6 md:py-6">
              {children}
            </div>
            {footer != null && (
              <div className="border-t border-[var(--border-subtle)] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-6">
                {footer}
              </div>
            )}
          </Frozen>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
