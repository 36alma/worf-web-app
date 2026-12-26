export const STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'] as const;
export type TaskStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
  BLOCKED: 'Blocked'
};

export const STATUS_COLORS: Record<TaskStatus, string> = {
  TODO: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/50 dark:text-zinc-300',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300',
  IN_REVIEW: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/30 dark:text-violet-300',
  DONE: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300',
  BLOCKED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300'
};

export const PRIORITIES = ['LOWEST', 'LOW', 'MEDIUM', 'HIGH', 'HIGHEST'] as const;
export type TaskPriority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Record<string, string> = {
  LOWEST: 'Lowest',
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  HIGHEST: 'Highest',
  NORMAL: 'Medium'
};

export const PRIORITY_COLORS: Record<string, string> = {
  HIGH: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300',
  HIGHEST: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300',
  NORMAL: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300',
  LOWEST: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300',
  LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300'
};

export const TASK_TYPES = ['STORY', 'TASK', 'BUG', 'EPIC', 'SUBTASK'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  STORY: 'Story',
  TASK: 'Task',
  BUG: 'Bug',
  EPIC: 'Epic',
  SUBTASK: 'Subtask'
};

export interface TaskCategory {
  task_category_id: string;
  name: string;
  color: string;
}

export interface TaskUser {
  assigneer_email?: string;
  assigneer_fullname?: string;
  reporter_email?: string;
  reporter_fullname?: string;
}

export interface Task {
  id: string;
  issue_key: string;
  summary: string;
  description: string | null;
  task_type: string;
  status: string;
  priority: string;
  parent_task_id: string | null;
  subtasks_total: number;
  subtasks_completed: number;
  created_at: string;
  updated_at: string;
  due_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  story_points?: number | null;
  is_archived?: boolean;
  assigneer_id?: TaskUser | null;
  reporter_id?: TaskUser | null;
  task_group_id?: string | null;
  categories?: TaskCategory[];
  sprint_id?: string | null;
  location?: TaskLocation;
}

/** Tells a task apart from the others in every response; its `id` is encrypted afresh each time. */
export const taskKey = (task: Pick<Task, 'issue_key' | 'created_at'>): string => `${task.issue_key}|${task.created_at}`;

export type TaskLocation = 'BACKLOG' | 'BOTH' | 'SPRINT';

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'CLOSED';

export interface Sprint {
  id: string;
  group_id: string;
  sprint_name: string;
  sprint_goal: string | null;
  start_date: string;
  end_date: string;
  status: SprintStatus;
  closed_at?: string | null;
  created_at: string;
  modified_at?: string | null;
}

export interface CommentAuthor {
  author_email: string;
  author_fullname: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  comment: string;
  created_at: string;
  updated_at: string;
  author?: CommentAuthor;
}

export interface TaskCommentResponse {
  task_comments: TaskComment[];
}

export interface TaskPanelResponse {
  tasks: Task[];
  current_page: number;
  total_pages: number;
  total_tasks: number;
}

export interface TimelineItem {
  id: string;
  title: string;
  start: string;
  end?: string;
}

export interface TaskHistoryItem {
  id: string;
  task_id: string;
  user_id?: string;
  action_type: string;
  old_value?: string;
  new_value?: string;
  created_at: string;
}

export interface GroupUser {
  user_id: string;
  full_name: string;
  email: string;
  username: string;
}
