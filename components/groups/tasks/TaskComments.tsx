import {useEffect, useMemo, useState, useCallback} from 'react';
import {getTaskComments, createTaskComment, deleteTaskComment} from '@/lib/api/tasks';
import {TaskComment} from './types';
import {Trash2, Send, MessageCircle, Loader2} from 'lucide-react';
import toast from 'react-hot-toast';
import {TooltipProvider, Tooltip, TooltipTrigger, TooltipContent} from '@/components/ui/tooltip';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import PopOnChange from '@/components/ui/PopOnChange';
import FieldError from '@/components/ui/FieldError';
import {useFieldValidation} from '@/hooks/useFieldValidation';
import {requiredText} from '@/lib/validation';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {usePermissions} from '@/hooks/usePermissions';
import {useAuthStore} from '@/lib/store/authStore';

export interface TaskCommentsProps {
  groupId: string;
  taskId: string;
  permissions: {
    read: boolean;
    create: boolean;
    modify: boolean;
    delete: boolean;
  };
}

/* ── Dátum formázó segédfüggvény ── */
function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('hu-HU', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/* ── Iniciálé generátor ── */
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

export default function TaskComments({groupId, taskId, permissions}: TaskCommentsProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const commentSchemas = useMemo(() => ({comment: requiredText(2000)}), []);
  const {errors: commentErrors, validateField: validateComment, validateAll: validateCommentAll, clearError: clearCommentError} =
    useFieldValidation(commentSchemas);
  const [isSending, setIsSending] = useState(false);
  const {busyKeys, runBusy} = useBusyKeys();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { hasGroupPermission } = usePermissions({ groupId, enabled: true });
  const canDelete = hasGroupPermission('group.task.comment.delete') || permissions.delete;
  const user = useAuthStore((s) => s.user);

  const fetchComments = useCallback(() => {
    if (!permissions.read) {
      setLoading(false);
      return;
    }

    getTaskComments({group_id: groupId, task_id: taskId})
      .then((res: any) => {
        const data = res.data?.data || res.data || {};
        // A backend TaskCommentResponse.task_comments tömbjét mentjük
        const commentsList: TaskComment[] = Array.isArray(data.task_comments)
          ? data.task_comments
          : Array.isArray(data)
            ? data
            : [];
        setComments(commentsList);
      })
      .catch(() => toast.error('Hiba a kommentek betöltésekor'))
      .finally(() => setLoading(false));
  }, [groupId, taskId, permissions.read]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  if (!permissions.read) return null;

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.create || isSending) return;
    if (!validateCommentAll({comment: newComment})) return;

    setIsSending(true);
    try {
      const res = await createTaskComment({
        group_id: groupId,
        task_id: taskId,
        text: newComment,
        comment: newComment,
      });
      const raw = res.data?.data || res.data;

      if (raw) {
        // A backend csak az új komment azonosítóját küldi vissza, a többit innen egészítjük ki.
        const now = new Date().toISOString();
        const newBackendComment: TaskComment = {
          id: raw.id || raw.task_comment_id,
          task_id: raw.task_id || taskId,
          comment: raw.comment || raw.text || newComment,
          created_at: raw.created_at || now,
          updated_at: raw.updated_at || raw.created_at || now,
          author: raw.author ?? {author_fullname: user?.fullname, author_email: user?.email},
        };
        setComments((prev) => [...prev, newBackendComment]);
      }

      setNewComment('');
      toast.success('Komment hozzáadva');
    } catch {
      toast.error('Hiba a komment elküldésekor');
    } finally {
      setIsSending(false);
    }
  };

  const executeDelete = () => {
    if (!confirmDeleteId || !canDelete) return;

    return runBusy([confirmDeleteId], async () => {
      try {
        await deleteTaskComment({group_id: groupId, task_comment_id: confirmDeleteId});
        setComments((prev) => prev.filter((c) => c.id !== confirmDeleteId));
        toast.success('Komment törölve');
      } catch {
        toast.error('A művelet sikertelen');
      }
    });
  };

  /* ── Módosítva logika: created_at vs updated_at ── */
  const isEdited = (created: string, updated: string): boolean => {
    return created !== updated;
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-5">
        {/* Section Header */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-accent/10">
            <MessageCircle size={15} className="text-accent" />
          </div>
          <h3 className="font-medium text-[var(--text-primary)] text-base tracking-tight">
            Kommentek
          </h3>
          {!loading && comments.length > 0 && (
            <span className="text-xs font-medium text-[var(--text-tertiary)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 tabular-nums">
              <PopOnChange value={comments.length}>{comments.length}</PopOnChange>
            </span>
          )}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="flex flex-col gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 animate-pulse">
                <div className="shrink-0 h-9 w-9 rounded-full bg-[var(--bg-elevated)]" />
                <div className="flex-1 flex flex-col gap-2 pt-1">
                  <div className="flex gap-2">
                    <div className="h-3.5 w-24 rounded bg-[var(--bg-elevated)]" />
                    <div className="h-3.5 w-32 rounded bg-[var(--bg-elevated)]" />
                  </div>
                  <div className="h-10 w-full rounded-lg bg-[var(--bg-elevated)]" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <ListMotion
            ids={comments.map((comment) => comment.id)}
            className="flex flex-col gap-1"
            whenEmpty={
              <div className="motion-fade-in flex flex-col items-center justify-center py-10 text-center rounded-lg border border-dashed border-[var(--border-default)]">
                <div className="flex items-center justify-center h-12 w-12 rounded-full bg-[var(--bg-hover)] mb-3">
                  <MessageCircle size={22} className="text-[var(--text-tertiary)]" />
                </div>
                <p className="text-sm text-[var(--text-tertiary)] italic font-medium">
                  Még senki nem szólt hozzá ehhez a feladathoz.
                </p>
                {permissions.create && (
                  <p className="text-xs text-[var(--text-tertiary)] mt-1 opacity-60">
                    Légy az első, aki hozzászól!
                  </p>
                )}
              </div>
            }
          >
            {comments.map((comment) => {
              const authorName = comment.author?.author_fullname || 'Ismeretlen';
              const hasAuthor = !!comment.author?.author_fullname;
              const initials = hasAuthor ? getInitials(authorName) : '?';
              const edited = isEdited(comment.created_at, comment.updated_at);

              return (
                <div
                  key={comment.id}
                  data-motion-id={comment.id}
                  data-busy={busyKeys.has(comment.id) || undefined}
                  className="relative group flex items-start justify-between py-3 px-2 -mx-2 rounded-lg transition-colors hover:bg-surface-hover"
                >
                  {/* Bal oldal: Avatar, Név, Dátum és Szöveg */}
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Avatar */}
                    <div
                      className={`flex shrink-0 h-9 w-9 items-center justify-center rounded-full font-medium text-xs select-none ring-2 ring-offset-1 ring-offset-[var(--bg-surface)] transition-shadow ${
                        hasAuthor
                          ? 'bg-surface-2 text-fg-secondary ring-border'
                          : 'bg-surface-2 text-fg-muted ring-border'
                      }`}
                    >
                      {initials}
                    </div>

                    {/* Content */}
                    <div className="flex flex-col gap-1 w-full pt-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Author Name */}
                        <span className="font-medium text-sm text-[var(--text-primary)] truncate max-w-[180px]">
                          {authorName}
                        </span>

                        {/* Email as subtle hint */}
                        {comment.author?.author_email && (
                          <span className="hidden sm:inline text-[11px] text-[var(--text-tertiary)] truncate max-w-[160px]">
                            {comment.author.author_email}
                          </span>
                        )}

                        {/* Separator dot */}
                        <span className="text-[var(--text-tertiary)] text-[8px]">•</span>

                        {/* Created Date */}
                        <span className="text-xs text-[var(--text-tertiary)] whitespace-nowrap">
                          {formatDate(comment.created_at)}
                        </span>

                        {/* Módosítva badge + Tooltip */}
                        {edited && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-[11px] text-[var(--text-tertiary)] italic cursor-default select-none opacity-70 hover:opacity-100 transition-opacity">
                                (Módosítva)
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs">
                              <p className="text-xs">
                                Módosítva: {formatDate(comment.updated_at)}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>

                      {/* Comment body */}
                      <div className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed break-words mt-0.5">
                        {comment.comment}
                      </div>
                    </div>
                  </div>

                  {/* Jobb oldal: Delete Button */}
                  {canDelete && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => setConfirmDeleteId(comment.id)}
                          disabled={busyKeys.has(comment.id)}
                          className="shrink-0 p-2 rounded-md text-fg-muted hover:text-danger hover:bg-danger-bg transition-colors disabled:opacity-30 disabled:cursor-not-allowed ml-2 flex items-center justify-center cursor-pointer"
                          aria-label="Komment törlése"
                        >
                          <Trash2 size={16} />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <p>Komment törlése</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              );
            })}
          </ListMotion>
        )}

        {/* ── New Comment Form ── */}
        {permissions.create && (
          <form onSubmit={handleAddComment} className="mt-2 flex gap-3 items-start">
            {/* Current user avatar placeholder */}
            <div className="flex shrink-0 h-9 w-9 items-center justify-center rounded-full bg-surface-2 text-fg-secondary font-medium text-xs select-none ring-2 ring-border ring-offset-1 ring-offset-[var(--bg-surface)] mt-0.5">
              ÉN
            </div>
            <div className="td-field flex-1 min-w-0 rounded-lg">
              <textarea
                value={newComment}
                onChange={(e) => {
                  setNewComment(e.target.value);
                  clearCommentError('comment');
                }}
                // Az üresen hagyott kommentmező nem hiba: küldés után is ilyen.
                onBlur={(e) => e.target.value && validateComment('comment', e.target.value)}
                placeholder="Írj egy kommentet..."
                rows={3}
                className="block w-full resize-y rounded-t-lg border-0 bg-transparent px-4 pt-3 pb-1 text-sm text-[var(--text-value)] placeholder-[var(--text-label)] outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    if (newComment.trim()) handleAddComment(e);
                  }
                }}
              />
              <FieldError messages={commentErrors.comment} />
              <div className="flex items-center justify-between gap-3 px-3 pb-2.5 pt-1">
                <span className="text-[11px] text-[var(--text-label)]">
                  Ctrl+Enter a küldéshez
                </span>
                <button
                  type="submit"
                  disabled={!newComment.trim() || isSending}
                  className="flex items-center gap-2 rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-white transition-all hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none active:scale-[0.97]"
                >
                  {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Küldés
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Komment törlése"
        message="Biztosan törölni szeretnéd ezt a kommentet? Ez a művelet nem vonható vissza."
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={executeDelete}
        confirmLabel="Törlés"
        cancelLabel="Mégse"
      />
    </TooltipProvider>
  );
}
