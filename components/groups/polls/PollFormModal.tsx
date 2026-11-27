'use client';

import {useEffect, useState, type ReactNode} from 'react';
import {useTranslations} from 'next-intl';
import {Plus, X} from 'lucide-react';
import toast from 'react-hot-toast';

import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import FieldError from '@/components/ui/FieldError';
import {Input} from '@/components/ui/Input';
import {Label} from '@/components/ui/Label';
import {Switch} from '@/components/ui/Switch';
import {Textarea} from '@/components/ui/Textarea';
import {createPoll, modifyPoll} from '@/lib/api/polls';
import {translatePollApiError} from '@/lib/i18n/polls';
import {
  MAX_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MAX_QUESTION_LENGTH,
  diffPollSettings,
  parseMaxChoices
} from '@/lib/polls/model';
import type {Poll} from '@/lib/polls/types';

export interface PollFormModalProps {
  open: boolean;
  groupId: string;
  /** Edit mode when given; the options are edited on the detail page (PollOptionsEditor), not here. */
  poll?: Poll | null;
  onClose: () => void;
  /** Create: the new poll's id; edit: the edited poll's id. */
  onSaved: (pollId: string) => void;
}

type FormErrors = Partial<Record<'question' | 'options' | 'maxChoices', string>>;

function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="text-xs text-[var(--text-tertiary)]">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function Field({label, htmlFor, children}: {label: string; htmlFor: string; children: ReactNode}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export default function PollFormModal({open, groupId, poll, onClose, onSaved}: PollFormModalProps) {
  const t = useTranslations('polls');
  const isEdit = Boolean(poll);
  const draftLocked = isEdit && poll?.status !== 'DRAFT';

  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [maxChoices, setMaxChoices] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [showResultsBeforeClose, setShowResultsBeforeClose] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  // Reset on every open: the edit form starts from the poll, the create form from scratch.
  useEffect(() => {
    if (!open) return;
    setQuestion(poll?.question ?? '');
    setOptions(['', '']);
    setAllowMultiple(poll?.allowMultiple ?? false);
    setMaxChoices(poll?.maxChoices != null ? String(poll.maxChoices) : '');
    setIsAnonymous(poll?.isAnonymous ?? false);
    setShowResultsBeforeClose(poll?.showResultsBeforeClose ?? false);
    setErrors({});
  }, [open, poll]);

  const validate = (): {errors: FormErrors; maxChoices: number | null; options: string[]} => {
    const next: FormErrors = {};
    const trimmed = question.trim();
    if (!trimmed) next.question = t('form.errors.question_required');
    else if (trimmed.length > MAX_QUESTION_LENGTH) {
      next.question = t('form.errors.question_too_long', {max: MAX_QUESTION_LENGTH});
    }

    const filled = options.map((option) => option.trim()).filter(Boolean);
    if (filled.some((option) => option.length > MAX_OPTION_LENGTH)) {
      next.options = t('form.errors.option_too_long', {max: MAX_OPTION_LENGTH});
    } else if (filled.length > MAX_POLL_OPTIONS) {
      next.options = t('form.errors.too_many_options', {max: MAX_POLL_OPTIONS});
    }

    const parsedMax = allowMultiple ? parseMaxChoices(maxChoices) : null;
    if (parsedMax === undefined) next.maxChoices = t('form.errors.max_choices_invalid');

    return {errors: next, maxChoices: parsedMax ?? null, options: filled};
  };

  const handleSubmit = async () => {
    const result = validate();
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0) return;

    setSaving(true);
    try {
      if (poll) {
        const changes = diffPollSettings(poll, {
          question,
          allowMultiple,
          maxChoices: result.maxChoices,
          isAnonymous,
          showResultsBeforeClose
        });
        if (Object.keys(changes).length > 0) {
          await modifyPoll({group_id: groupId, poll_id: poll.id, ...changes});
          toast.success(t('toasts.saved'));
        }
        onSaved(poll.id);
      } else {
        const {data} = await createPoll({
          group_id: groupId,
          question: question.trim(),
          ...(result.options.length > 0 ? {options: result.options} : {}),
          allow_multiple: allowMultiple,
          ...(allowMultiple && result.maxChoices !== null ? {max_choices: result.maxChoices} : {}),
          is_anonymous: isAnonymous,
          show_results_before_close: showResultsBeforeClose
        });
        const pollId = (data as {poll_id?: string; data?: {poll_id?: string}})?.poll_id ?? data?.data?.poll_id ?? '';
        toast.success(t('toasts.created'));
        onSaved(pollId);
      }
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    } finally {
      setSaving(false);
    }
  };

  const updateOption = (index: number, value: string) =>
    setOptions((current) => current.map((option, i) => (i === index ? value : option)));

  return (
    <Modal
      open={open}
      title={isEdit ? t('form.edit_title') : t('form.create_title')}
      onClose={() => !saving && onClose()}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t('form.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void handleSubmit()} loading={saving}>
            {isEdit ? t('form.save') : t('form.create')}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {draftLocked && (
          <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-secondary)]">
            {t('form.active_locked')}
          </p>
        )}

        <Field label={t('form.question')} htmlFor="poll-question">
          <Textarea
            id="poll-question"
            value={question}
            maxLength={MAX_QUESTION_LENGTH}
            rows={2}
            disabled={draftLocked}
            placeholder={t('form.question_placeholder')}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <FieldError messages={errors.question} />
        </Field>

        {!isEdit && (
          <div className="space-y-2">
            <Label>{t('form.options')}</Label>
            <p className="text-xs text-[var(--text-tertiary)]">{t('form.options_hint')}</p>
            <div className="space-y-2">
              {options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    value={option}
                    maxLength={MAX_OPTION_LENGTH}
                    aria-label={t('form.option_placeholder', {index: index + 1})}
                    placeholder={t('form.option_placeholder', {index: index + 1})}
                    onChange={(event) => updateOption(index, event.target.value)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('form.remove_option')}
                    title={t('form.remove_option')}
                    disabled={options.length <= 1}
                    onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              startIcon={<Plus className="h-4 w-4" />}
              disabled={options.length >= MAX_POLL_OPTIONS}
              onClick={() => setOptions((current) => [...current, ''])}
            >
              {t('form.add_option')}
            </Button>
            <FieldError messages={errors.options} />
          </div>
        )}

        <div className="space-y-4 rounded-lg border border-[var(--border-subtle)] p-4">
          <SwitchRow
            id="poll-allow-multiple"
            label={t('form.allow_multiple')}
            checked={allowMultiple}
            disabled={draftLocked}
            onChange={setAllowMultiple}
          />
          {allowMultiple && (
            <Field label={t('form.max_choices')} htmlFor="poll-max-choices">
              <Input
                id="poll-max-choices"
                type="number"
                inputMode="numeric"
                min={2}
                className="w-32"
                value={maxChoices}
                disabled={draftLocked}
                onChange={(event) => setMaxChoices(event.target.value)}
              />
              <p className="text-xs text-[var(--text-tertiary)]">{t('form.max_choices_hint')}</p>
              <FieldError messages={errors.maxChoices} />
            </Field>
          )}
          <SwitchRow
            id="poll-anonymous"
            label={t('form.is_anonymous')}
            hint={t('form.is_anonymous_hint')}
            checked={isAnonymous}
            disabled={draftLocked}
            onChange={setIsAnonymous}
          />
          <SwitchRow
            id="poll-results-early"
            label={t('form.show_results_before_close')}
            hint={t('form.show_results_before_close_hint')}
            checked={showResultsBeforeClose}
            onChange={setShowResultsBeforeClose}
          />
        </div>
      </div>
    </Modal>
  );
}
