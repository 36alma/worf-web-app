'use client';

import {useEffect, useState} from 'react';
import {useTranslations} from 'next-intl';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import {SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {Check, GripVertical, Pencil, Plus, Trash2, X} from 'lucide-react';
import toast from 'react-hot-toast';

import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {Input} from '@/components/ui/Input';
import {addPollOption, deletePollOption, modifyPollOption, reorderPollOptions} from '@/lib/api/polls';
import {translatePollApiError} from '@/lib/i18n/polls';
import {MAX_OPTION_LENGTH, MAX_POLL_OPTIONS} from '@/lib/polls/model';
import type {PollOption} from '@/lib/polls/types';

export interface PollOptionsEditorProps {
  groupId: string;
  pollId: string;
  options: PollOption[];
  /** `DRAFT` + `group.poll.modify`; otherwise a plain read-only list. */
  editable: boolean;
  /** Re-reads the poll after a change (also after a failed reorder, to undo the optimistic move). */
  onChanged: () => void;
}

function OptionRow({
  option,
  index,
  editable,
  busy,
  onRename,
  onDelete
}: {
  option: PollOption;
  index: number;
  editable: boolean;
  busy: boolean;
  onRename: (text: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const t = useTranslations('polls');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(option.text);
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id: option.id,
    disabled: !editable || editing
  });

  useEffect(() => setText(option.text), [option.text]);

  const save = async () => {
    const trimmed = text.trim();
    if (!trimmed || trimmed === option.text) {
      setEditing(false);
      setText(option.text);
      return;
    }
    if (await onRename(trimmed)) setEditing(false);
  };

  return (
    <li
      ref={setNodeRef}
      style={{transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : undefined}}
      className="flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2"
    >
      {editable ? (
        <button
          type="button"
          className="cursor-grab touch-none text-[var(--text-tertiary)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed"
          aria-label={t('options.drag_handle')}
          title={t('options.drag_handle')}
          disabled={editing}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      ) : (
        <span className="w-5 text-right text-sm tabular-nums text-[var(--text-tertiary)]">{index + 1}.</span>
      )}

      {editing ? (
        <form
          className="flex flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Input
            autoFocus
            value={text}
            maxLength={MAX_OPTION_LENGTH}
            aria-label={t('options.rename')}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setEditing(false);
                setText(option.text);
              }
            }}
          />
          <Button type="submit" variant="ghost" size="sm" loading={busy} aria-label={t('options.save')} title={t('options.save')}>
            <Check className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t('options.cancel')}
            title={t('options.cancel')}
            onClick={() => {
              setEditing(false);
              setText(option.text);
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1 break-words text-sm text-[var(--text-primary)]">{option.text}</span>
          {editable && (
            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('options.rename')}
                title={t('options.rename')}
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('options.delete')}
                title={t('options.delete')}
                disabled={busy}
                onClick={onDelete}
              >
                <Trash2 className="h-4 w-4 text-[var(--danger)]" />
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

export default function PollOptionsEditor({groupId, pollId, options, editable, onChanged}: PollOptionsEditorProps) {
  const t = useTranslations('polls');
  const [items, setItems] = useState(options);
  const [newText, setNewText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PollOption | null>(null);

  useEffect(() => setItems(options), [options]);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 5}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates})
  );

  const handleDragEnd = async ({active, over}: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((option) => option.id === active.id);
    const to = items.findIndex((option) => option.id === over.id);
    if (from < 0 || to < 0) return;
    const reordered = arrayMove(items, from, to);
    setItems(reordered);
    try {
      await reorderPollOptions({group_id: groupId, poll_id: pollId, option_ids: reordered.map((option) => option.id)});
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    }
    onChanged();
  };

  const handleAdd = async () => {
    const text = newText.trim();
    if (!text) return;
    setAdding(true);
    try {
      await addPollOption({group_id: groupId, poll_id: pollId, text});
      setNewText('');
      onChanged();
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    } finally {
      setAdding(false);
    }
  };

  const handleRename = async (option: PollOption, text: string) => {
    setBusyId(option.id);
    try {
      await modifyPollOption({group_id: groupId, poll_id: pollId, option_id: option.id, text});
      onChanged();
      return true;
    } catch (error) {
      toast.error(translatePollApiError(t, error));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    const option = pendingDelete;
    setPendingDelete(null);
    if (!option) return;
    setBusyId(option.id);
    try {
      await deletePollOption({group_id: groupId, poll_id: pollId, option_id: option.id});
      onChanged();
    } catch (error) {
      toast.error(translatePollApiError(t, error));
    } finally {
      setBusyId(null);
    }
  };

  const limitReached = items.length >= MAX_POLL_OPTIONS;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t('options.title')}</h2>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--text-tertiary)]">{t('options.empty')}</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => void handleDragEnd(event)}>
          <SortableContext items={items.map((option) => option.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {items.map((option, index) => (
                <OptionRow
                  key={option.id}
                  option={option}
                  index={index}
                  editable={editable}
                  busy={busyId === option.id}
                  onRename={(text) => handleRename(option, text)}
                  onDelete={() => setPendingDelete(option)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {editable && (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void handleAdd();
          }}
        >
          <Input
            value={newText}
            maxLength={MAX_OPTION_LENGTH}
            disabled={limitReached}
            placeholder={limitReached ? t('options.limit_reached', {max: MAX_POLL_OPTIONS}) : t('options.add_placeholder')}
            aria-label={t('options.add_placeholder')}
            onChange={(event) => setNewText(event.target.value)}
          />
          <Button
            type="submit"
            variant="secondary"
            startIcon={<Plus className="h-4 w-4" />}
            loading={adding}
            disabled={limitReached || !newText.trim()}
          >
            {t('options.add')}
          </Button>
        </form>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('confirm.delete_option_title')}
        message={t('confirm.delete_option_message', {text: pendingDelete?.text ?? ''})}
        cancelLabel={t('confirm.cancel')}
        confirmLabel={t('options.delete')}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </section>
  );
}
