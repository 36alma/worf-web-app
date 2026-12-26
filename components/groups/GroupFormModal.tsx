'use client';

import {FormEvent, useMemo, useState} from 'react';
import toast from 'react-hot-toast';
import {useTranslations} from 'next-intl';
import {createGroup, modifyGroupBase} from '@/lib/api/groups';
import Button from '@/components/ui/Button';
import FieldError from '@/components/ui/FieldError';
import {Input} from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import {Textarea} from '@/components/ui/Textarea';
import {useFieldValidation} from '@/hooks/useFieldValidation';
import {notifyGroupsChanged} from '@/hooks/useUserGroups';
import {optionalText, requiredText} from '@/lib/validation';

interface EditedGroup {
  id: string;
  name: string;
  description: string;
}

export interface GroupFormModalProps {
  open: boolean;
  /** The group to edit; without one the form creates a new group. */
  group?: EditedGroup | null;
  onClose: () => void;
  /** Called after a successful save, when the lists that listen to `notifyGroupsChanged` are already loading again. */
  onSaved?: () => void;
}

export default function GroupFormModal({open, group = null, onClose, onSaved}: GroupFormModalProps) {
  const t = useTranslations('admin');
  return (
    <Modal open={open} title={group ? t('edit_group_title') : t('create_group_title')} onClose={onClose}>
      <GroupForm group={group} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

/** Mounted only while the window is open, so every opening starts from the group's own values and without errors. */
function GroupForm({group, onClose, onSaved}: Pick<GroupFormModalProps, 'group' | 'onClose' | 'onSaved'>) {
  const t = useTranslations('admin');
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [saving, setSaving] = useState(false);
  const schemas = useMemo(() => ({name: requiredText(150), description: optionalText(1000)}), []);
  const {errors, validateField, validateAll} = useFieldValidation(schemas);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateAll({name, description})) return;

    setSaving(true);
    try {
      const values = {name, description: description || undefined};
      if (group) await modifyGroupBase({group_id: group.id, ...values});
      else await createGroup(values);
    } catch {
      toast.error(t('save_error'));
      setSaving(false);
      return;
    }
    toast.success(t('save_success'));
    notifyGroupsChanged();
    onClose();
    onSaved?.();
  };

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div>
        <label htmlFor="group-form-name" className="mb-1 block text-sm text-fg-secondary">
          {t('columns.group_name')}
        </label>
        <Input
          id="group-form-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={(event) => validateField('name', event.target.value)}
          required
        />
        <FieldError messages={errors.name} />
      </div>
      <div>
        <label htmlFor="group-form-description" className="mb-1 block text-sm text-fg-secondary">
          {t('columns.description')}
        </label>
        <Textarea
          id="group-form-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          onBlur={(event) => validateField('description', event.target.value)}
          rows={3}
        />
        <FieldError messages={errors.description} />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" type="button" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button variant="primary" type="submit" loading={saving}>
          {saving ? t('saving') : t('save')}
        </Button>
      </div>
    </form>
  );
}
