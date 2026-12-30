'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import FieldError from '@/components/ui/FieldError';
import MarkedInput from '@/components/ui/MarkedInput';
import { checkFilename, type FilenameIssue } from '@/lib/validation/filename';
import { MAX_FILENAME_LENGTH } from '@/lib/validation/patterns';
import { filenameSchema } from '@/lib/validation/schemas';
import { sanitizeFilename } from '@/lib/utils/formatFiles';

const nameFormSchema = z.object({ name: filenameSchema });
type NameFormValues = z.infer<typeof nameFormSchema>;

export interface NameDialogProps {
  open: boolean;
  title: string;
  label: string;
  initialValue?: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}

export default function NameDialog({ open, title, label, initialValue, submitLabel, onSubmit, onClose }: NameDialogProps) {
  const t = useTranslations('files');
  const tv = useTranslations('validation');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<NameFormValues>({ resolver: zodResolver(nameFormSchema), defaultValues: { name: initialValue ?? '' } });

  useEffect(() => {
    if (open) {
      reset({ name: initialValue ?? '' });
    }
  }, [open, initialValue, reset]);

  // Checked while typing, so the faulty parts can be marked in the field itself.
  const name = useWatch({ control, name: 'name' });
  const { issues, parts } = useMemo(() => checkFilename(name), [name]);
  const sanitized = issues.length > 0 ? sanitizeFilename(name) : null;
  const suggestion = sanitized !== null && filenameSchema.safeParse(sanitized).success ? sanitized : null;

  const describeIssue = (issue: FilenameIssue) => {
    if (issue.kind === 'too_long') return t('nameDialog.issues.tooLong', { max: MAX_FILENAME_LENGTH, length: issue.length });
    if (issue.kind === 'dots') return t('nameDialog.issues.dots');
    return t('nameDialog.issues.characters', { characters: issue.characters.join(' ') });
  };
  // Only a blank name has an error but no issue.
  const submitError = errors.name?.message ? tv(errors.name.message as never) : undefined;
  const problems = issues.length > 0 ? issues.map(describeIssue) : submitError ? [submitError] : [];

  const onValid = handleSubmit(async (values) => {
    setIsSubmitting(true);
    try {
      await onSubmit(values.name);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  });

  return (
    <Modal open={open} title={title} onClose={() => (isSubmitting ? undefined : onClose())}>
      <form onSubmit={onValid} className="space-y-4">
        <div>
          <label htmlFor="name-dialog-input" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-tertiary)]">
            {label}
          </label>
          <MarkedInput
            id="name-dialog-input"
            {...register('name')}
            parts={parts}
            autoComplete="off"
            disabled={isSubmitting}
            aria-invalid={problems.length > 0}
            aria-describedby={problems.length > 0 ? 'name-dialog-problems' : undefined}
          />
          <div id="name-dialog-problems">
            {problems.map((problem) => (
              <FieldError key={problem} messages={problem} className="break-words" />
            ))}
          </div>
          {suggestion && (
            <button
              type="button"
              onClick={() => setValue('name', suggestion, { shouldValidate: true })}
              className="mt-1.5 break-all text-left text-xs text-[var(--accent)] hover:underline"
            >
              {t('nameDialog.sanitizeSuggestion', { suggestion })}
            </button>
          )}
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {t('upload.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
