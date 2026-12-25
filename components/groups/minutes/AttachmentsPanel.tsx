'use client';

import {useRef, useState} from 'react';
import {useTranslations} from 'next-intl';
import {Download, FileDown, Paperclip, Trash2} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {buildDownloadUrl, requestDownload} from '@/lib/api/files';
import {uploadFile} from '@/lib/utils/uploadFile';
import {exportMinutesPdf, linkAttachment, unlinkAttachment} from '@/lib/api/minutes';
import {translateMinutesApiError} from '@/lib/i18n/minutes';
import {stableKeys} from '@/lib/utils/stableKeys';
import type {MinutesAttachment, MinutesExportResult} from './types';

export interface AttachmentsPanelProps {
  groupId: string;
  minutesId: string;
  attachments: MinutesAttachment[];
  canManage: boolean;
  onChange: (attachments: MinutesAttachment[]) => void;
  /**
   * A new PDF was attached (`cached: false`): the parent re-reads the record so the list carries the server's
   * attachment, not a guess. Without it the panel appends a local entry instead.
   */
  onExported?: () => void;
}

const attachmentName = (attachment: MinutesAttachment) => attachment.label ?? attachment.original_name ?? attachment.file_id;

export default function AttachmentsPanel({
  groupId,
  minutesId,
  attachments,
  canManage,
  onChange,
  onExported
}: AttachmentsPanelProps) {
  const t = useTranslations('group_minutes');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [running, setRunning] = useState<'upload' | 'export' | null>(null);
  const {busyKeys, runBusy} = useBusyKeys();
  const [removeTarget, setRemoveTarget] = useState<MinutesAttachment | null>(null);
  const keys = stableKeys(attachments, attachmentName);

  const handleUpload = async (file: File) => {
    setRunning('upload');
    try {
      const fileId = await uploadFile(file, {scope: 'group', groupId});
      const {data} = await linkAttachment({group_id: groupId, minutes_id: minutesId, file_id: fileId, label: file.name});
      const attachmentId = (data as {attachment_id: string}).attachment_id;
      onChange([...attachments, {id: attachmentId, minutes_id: minutesId, file_id: fileId, label: file.name}]);
    } catch (error) {
      toast.error(translateMinutesApiError(t, error, 'errors.default'));
    } finally {
      setRunning(null);
    }
  };

  const handleRemove = (attachment: MinutesAttachment) =>
    runBusy([attachment.id], async () => {
      try {
        await unlinkAttachment({group_id: groupId, attachment_id: attachment.id});
        onChange(attachments.filter((a) => a.id !== attachment.id));
      } catch (error) {
        toast.error(translateMinutesApiError(t, error, 'errors.default'));
      }
    });

  const handleDownload = async (fileId: string) => {
    try {
      const {data} = await requestDownload(fileId);
      window.open(buildDownloadUrl(data.download_token), '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast.error(translateMinutesApiError(t, error, 'errors.default'));
    }
  };

  const handleExportPdf = async () => {
    setRunning('export');
    try {
      const {data} = await exportMinutesPdf({group_id: groupId, minutes_id: minutesId});
      const {file_id: fileId, cached} = data as MinutesExportResult;
      // Identical content answers with the file that already exists (`cached: true`) and attaches nothing,
      // so the list stays as it is. Only a fresh export shows up as a new attachment.
      if (cached) {
        toast.success(t('attachments.export_cached'));
        return;
      }
      if (onExported) {
        onExported();
      } else if (!attachments.some((a) => a.file_id === fileId)) {
        onChange([...attachments, {id: `pdf-${fileId}`, minutes_id: minutesId, file_id: fileId, label: t('attachments.exported_label')}]);
      }
      toast.success(t('attachments.exported'));
    } catch (error) {
      toast.error(translateMinutesApiError(t, error, 'errors.default'));
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-default)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-[var(--text-primary)]">{t('attachments.title')}</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            loading={running === 'export'}
            disabled={running !== null}
            onClick={handleExportPdf}
            startIcon={<FileDown className="h-4 w-4" />}
          >
            {t('attachments.export_pdf')}
          </Button>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              loading={running === 'upload'}
              disabled={running !== null}
              onClick={() => fileInputRef.current?.click()}
              startIcon={<Paperclip className="h-4 w-4" />}
            >
              {t('attachments.add')}
            </Button>
          )}
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUpload(file);
          e.target.value = '';
        }}
      />
      <ListMotion as="ul" ids={keys} className="space-y-1 text-sm text-[var(--text-primary)]">
        {attachments.map((a, index) => (
          <li
            key={keys[index]}
            data-motion-id={keys[index]}
            data-busy={busyKeys.has(a.id) || undefined}
            className="flex items-center justify-between rounded-md"
          >
            <span className="min-w-0 truncate">
              {attachmentName(a)}
              {a.original_name && a.label && a.label !== a.original_name && (
                <span className="ml-2 text-xs text-[var(--text-tertiary)]">{a.original_name}</span>
              )}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => handleDownload(a.file_id)} aria-label={t('attachments.download')}>
                <Download className="h-4 w-4" />
              </Button>
              {canManage && (
                <Button variant="ghost" size="sm" onClick={() => setRemoveTarget(a)} aria-label={t('attachments.remove')}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ListMotion>

      <ConfirmDialog
        open={removeTarget !== null}
        title={t('attachments.remove_confirm')}
        message={removeTarget ? attachmentName(removeTarget) : ''}
        confirmLabel={t('attachments.remove')}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) void handleRemove(removeTarget);
        }}
      />
    </div>
  );
}
