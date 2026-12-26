import type {TaskCategory} from './types';

interface RawTaskCategory {
  id?: string;
  task_category_id?: string;
  name?: string;
  color?: string;
}

/** The backend calls the same identifier `id` in the list and `task_category_id` in the answer to a creation. */
export function toTaskCategory(raw: RawTaskCategory): TaskCategory {
  return {task_category_id: raw.task_category_id ?? raw.id ?? '', name: raw.name ?? '', color: raw.color ?? ''};
}

/** The answer of `task/category/get`: `{task_categories: [{id, name, color, …}]}`. */
export function parseTaskCategories(payload: unknown): TaskCategory[] {
  const data = (payload as {data?: unknown} | null)?.data ?? payload;
  const list = Array.isArray(data) ? data : (data as {task_categories?: unknown} | null)?.task_categories;
  return Array.isArray(list) ? list.map(toTaskCategory) : [];
}
