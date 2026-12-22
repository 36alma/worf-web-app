import type { ReactNode } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Button from './Button';
import Frozen from './Frozen';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  cancelLabel?: string;
  confirmLabel?: string;
  /** Extra content under the message — e.g. an option the confirmed action takes into account. */
  children?: ReactNode;
}

export default function ConfirmDialog({ open, title, message, onCancel, onConfirm, cancelLabel, confirmLabel, children }: ConfirmDialogProps) {
  const t = useTranslations('common');

  return (
    <AlertDialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/60" />
        <AlertDialog.Content className="dialog-content fixed inset-0 z-50 m-auto h-fit max-h-[92dvh] w-[min(92vw,520px)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5">
          <Frozen open={open}>
            <AlertDialog.Title className="mb-2 flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
              <AlertTriangle size={18} strokeWidth={1.75} className="text-[var(--warning)]" />
              {title}
            </AlertDialog.Title>
            <AlertDialog.Description className={`text-sm text-[var(--text-secondary)] ${children ? 'mb-3' : 'mb-4'}`}>{message}</AlertDialog.Description>
            {children && <div className="mb-4">{children}</div>}
            <div className="flex justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button className='p-2' variant="secondary" onClick={onCancel}>
                  {cancelLabel ?? t('cancel')}
                </Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button className='p-2' variant="danger" onClick={onConfirm}>
                  {confirmLabel ?? t('confirm')}
                </Button>
              </AlertDialog.Action>
            </div>
          </Frozen>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
