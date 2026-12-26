import {useEffect, useMemo, useState} from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import FieldError from '@/components/ui/FieldError';
import ListMotion from '@/components/ui/ListMotion';
import {parseTaskCategories, toTaskCategory} from './taskCategories';
import {TaskCategory} from './types';
import {getTaskCategories, createTaskCategory, deleteTaskCategory} from '@/lib/api/tasks';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useFieldValidation} from '@/hooks/useFieldValidation';
import {requiredText} from '@/lib/validation';
import {Trash2, Plus} from 'lucide-react';
import toast from 'react-hot-toast';

export interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  permissions: {
    read: boolean;
    create: boolean;
    modify: boolean;
    delete: boolean;
  };
}

export default function CategoryManagerModal({open, onClose, groupId, permissions}: CategoryManagerModalProps) {
  const [categories, setCategories] = useState<TaskCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const {busyKeys, runBusy} = useBusyKeys();
  const [newColor, setNewColor] = useState('#e8590c'); // default accent
  const schemas = useMemo(() => ({name: requiredText(100)}), []);
  const {errors, validateField, validateAll, clearError} = useFieldValidation(schemas);

  useEffect(() => {
    if (open && permissions.read) {
      setLoading(true);
      getTaskCategories({group_id: groupId})
        .then((res) => setCategories(parseTaskCategories(res.data)))
        .catch(() => toast.error('Kategóriák betöltése sikertelen'))
        .finally(() => setLoading(false));
    }
  }, [open, groupId, permissions.read]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.create) return;
    if (!validateAll({name: newName})) return;

    setIsCreating(true);
    try {
      const res = await createTaskCategory({
        group_id: groupId,
        name: newName,
        color: newColor,
        is_global: false
      });
      // The answer holds only the id of the new category.
      setCategories((prev) => [...prev, toTaskCategory({name: newName, color: newColor, ...(res.data?.data || res.data)})]);
      setNewName('');
      toast.success('Kategória létrehozva');
    } catch {
      toast.error('Hiba a létrehozás során');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = (categoryId: string) => {
    if (!permissions.delete) return;
    return runBusy([categoryId], async () => {
      try {
        await deleteTaskCategory({group_id: groupId, task_category_id: categoryId});
        setCategories((prev) => prev.filter(c => c.task_category_id !== categoryId));
        toast.success('Kategória törölve');
      } catch {
        toast.error('Hiba a törlés során');
      }
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Címkék Kezelése">
      <div className="flex flex-col gap-6">
        {!permissions.read ? (
          <p className="text-sm text-[var(--text-secondary)]">Nincs jogosultságod a kategóriák olvasásához.</p>
        ) : loading ? (
          <div className="h-20 animate-pulse rounded bg-[var(--bg-elevated)]" />
        ) : (
          <ListMotion
            ids={categories.map((cat) => cat.task_category_id)}
            className="flex flex-col gap-2"
            whenEmpty={<p className="motion-fade-in text-sm text-[var(--text-secondary)] italic">Nincsenek még címkék.</p>}
          >
            {categories.map((cat) => (
              <div
                key={cat.task_category_id}
                data-motion-id={cat.task_category_id}
                data-busy={busyKeys.has(cat.task_category_id) || undefined}
                className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] px-3 py-2">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 rounded-full" style={{backgroundColor: cat.color}} />
                  <span className="text-sm font-medium text-[var(--text-primary)]">{cat.name}</span>
                </div>
                {permissions.delete && (
                  <button onClick={() => handleDelete(cat.task_category_id)} className="text-fg-muted transition-colors hover:text-danger">
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </ListMotion>
        )}

        {permissions.create && (
          <form onSubmit={handleCreate} className="mt-2 flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-4">
            <h4 className="text-section text-fg">Új címke</h4>
            <div className="flex gap-2">
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded-md bg-transparent p-1"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  clearError('name');
                }}
                // An empty field is no mistake here: it is what remains after adding a category.
                onBlur={(e) => e.target.value && validateField('name', e.target.value)}
                placeholder="Címke neve"
                className="flex-1 rounded-md border border-border bg-surface-input px-3 py-2 text-sm text-fg outline-none focus-visible:border-border-focus focus-visible:ring-2 focus-visible:ring-accent/50"
              />
              <Button type="submit" variant="primary" loading={isCreating} disabled={!newName.trim()} className="px-3" startIcon={<Plus size={16} />} />
            </div>
            <FieldError messages={errors.name} />
          </form>
        )}
      </div>
    </Modal>
  );
}
