'use client';

import {useCallback, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import toast from 'react-hot-toast';
import {CornerDownRight, MessageSquare, Pencil, Trash2} from 'lucide-react';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ListMotion from '@/components/ui/ListMotion';
import Skeleton from '@/components/ui/Skeleton';
import {Textarea} from '@/components/ui/Textarea';
import ReactionBar from '@/components/posts/ReactionBar';
import {useBusyKeys} from '@/hooks/useBusyKeys';
import {useReloadable} from '@/hooks/useReloadable';
import {
  createPostComment,
  deletePostComment,
  getPostComments,
  modifyPostComment,
  togglePostReaction,
  type PostReactionEmoji
} from '@/lib/api/posts';
import {findArray, httpStatus, normalizeComment, numberField, type PostComment} from '@/lib/posts/model';
import {stableKeys} from '@/lib/utils/stableKeys';
import {formatDateTime} from '@/components/posts/PostReadScreen';

const PAGE_SIZE = 20;
const MAX_LENGTH = 2000;

interface PostCommentsProps {
  groupId?: string;
  postId: string;
  canComment: boolean;
  canDeleteOther: boolean;
}

interface Draft {
  mode: 'reply' | 'edit';
  /** The comment replied to or edited, by its key: a reload in the meantime gives it another id. */
  key: string;
}

interface LoadedComments {
  comments: PostComment[];
  total: number;
  pages: number;
  hasMore: boolean;
}

const commentKey = (comment: PostComment) => `${comment.createdAt}|${comment.author?.name ?? ''}`;

/** A deleted comment only stays visible as a placeholder for its replies. */
const isShown = (comment: PostComment) => !comment.deleted || comment.replies.length > 0;

const patchComment = (list: PostComment[], id: string, patch: (comment: PostComment) => PostComment): PostComment[] =>
  list.map((comment) =>
    comment.id === id ? patch(comment) : {...comment, replies: patchComment(comment.replies, id, patch)}
  );

export default function PostComments({groupId, postId, canComment, canDeleteOther}: PostCommentsProps) {
  const t = useTranslations('posts.comments');
  const postsT = useTranslations('posts');
  const locale = useLocale();

  const [pages, setPages] = useState(1);
  const [newText, setNewText] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftText, setDraftText] = useState('');
  const [busy, setBusy] = useState(false);
  const {busyKeys, runBusy} = useBusyKeys();
  const [deleting, setDeleting] = useState<{comment: PostComment; key: string} | null>(null);

  const load = useCallback(async (): Promise<LoadedComments> => {
    try {
      const results = await Promise.all(
        Array.from({length: pages}, (_, index) => getPostComments(groupId, postId, index + 1, PAGE_SIZE))
      );
      const comments = results.flatMap((response) =>
        findArray(response.data, ['comments'])
          .map(normalizeComment)
          .filter((comment): comment is PostComment => Boolean(comment))
      );
      const lastPage = results[results.length - 1]?.data;
      return {
        comments,
        total: numberField(lastPage, ['total_comments'], comments.length),
        pages,
        hasMore: findArray(lastPage, ['comments']).length === PAGE_SIZE
      };
    } catch (error) {
      toast.error(t('loadError'));
      throw error;
    }
  }, [groupId, postId, pages, t]);
  const {data, isLoading, isInitialLoading, reload, update} = useReloadable(load, `${groupId ?? ''}|${postId}`);

  const comments = (data?.comments ?? []).filter(isShown);
  const listed = comments.flatMap((comment) => [comment, ...comment.replies.filter(isShown)]);
  const keys = stableKeys(listed, commentKey);
  const keyOf = new Map(listed.map((comment, index) => [comment, keys[index]]));

  const reportError = (error: unknown, fallback: string) => {
    toast.error(httpStatus(error) === 403 ? t('forbidden') : fallback);
  };

  const submitNew = async () => {
    const content = newText.trim();
    if (!content) return;
    setBusy(true);
    try {
      await createPostComment(groupId, postId, content);
      setNewText('');
      toast.success(t('added'));
      await reload();
    } catch (error) {
      reportError(error, t('saveError'));
    } finally {
      setBusy(false);
    }
  };

  const submitDraft = async () => {
    const content = draftText.trim();
    const target = draft && listed.find((comment) => keyOf.get(comment) === draft.key);
    if (!target || !content) return;
    setBusy(true);
    try {
      if (draft.mode === 'reply') {
        await createPostComment(groupId, postId, content, target.id);
      } else {
        await modifyPostComment(groupId, target.id, content);
      }
      setDraft(null);
      setDraftText('');
      await reload();
    } catch (error) {
      reportError(error, t('saveError'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    deleting &&
    runBusy([deleting.key], async () => {
      try {
        await deletePostComment(groupId, deleting.comment.id);
        await reload();
      } catch (error) {
        reportError(error, t('deleteError'));
      }
    });

  const toggleReaction = async (comment: PostComment, emoji: PostReactionEmoji, on: boolean) => {
    const apply = (state: boolean) =>
      update((current) => ({
        ...current,
        comments: patchComment(current.comments, comment.id, (patched) => ({
          ...patched,
          myReactions: state ? [...patched.myReactions, emoji] : patched.myReactions.filter((e) => e !== emoji),
          reactions: {...patched.reactions, [emoji]: Math.max(0, (patched.reactions[emoji] ?? 0) + (state ? 1 : -1))}
        }))
      }));
    apply(on);
    try {
      await togglePostReaction(groupId, {post_id: postId, comment_id: comment.id, emoji}, on);
    } catch (error) {
      apply(!on);
      reportError(error, t('reactionError'));
    }
  };

  const renderEditor = (onCancel: () => void) => (
    <div className="motion-rise-in mt-2 space-y-2">
      <Textarea
        value={draftText}
        maxLength={MAX_LENGTH}
        rows={3}
        autoFocus
        onChange={(event) => setDraftText(event.target.value)}
        placeholder={draft?.mode === 'reply' ? t('replyPlaceholder') : t('placeholder')}
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {t('cancel')}
        </Button>
        <Button size="sm" variant="primary" onClick={() => void submitDraft()} loading={busy} disabled={busy || !draftText.trim()}>
          {draft?.mode === 'edit' ? t('save') : t('reply')}
        </Button>
      </div>
    </div>
  );

  const renderComment = (comment: PostComment, isReply: boolean) => {
    const key = keyOf.get(comment)!;
    const replies = comment.replies.filter(isShown);
    const editing = draft?.mode === 'edit' && draft.key === key;
    const replying = draft?.mode === 'reply' && draft.key === key;
    const canDelete = !comment.deleted && (comment.isMine || canDeleteOther);
    const authorName = comment.author ? comment.author.name || postsT('unknownAuthor') : t('deletedUser');

    return (
      <li
        key={key}
        data-motion-id={key}
        data-busy={busyKeys.has(key) || undefined}
        className={isReply ? 'mt-3 border-l border-[var(--border-subtle)] pl-3' : 'py-3'}
      >
        {comment.deleted ? (
          <p className="text-[13px] italic text-[var(--text-tertiary)]">{t('deletedComment')}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-[var(--text-tertiary)]">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">{authorName}</span>
              <time>{formatDateTime(comment.createdAt, locale, '')}</time>
              {comment.editedAt && <span>· {t('edited')}</span>}
            </div>
            {editing ? (
              renderEditor(() => setDraft(null))
            ) : (
              <p className="mt-1 whitespace-pre-wrap break-words text-[14px] text-[var(--text-secondary)]">{comment.content}</p>
            )}
            {!editing && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ReactionBar
                  counts={comment.reactions}
                  mine={comment.myReactions}
                  canReact={canComment}
                  onToggle={(emoji, on) => void toggleReaction(comment, emoji, on)}
                />
                {canComment && !isReply && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                    onClick={() => {
                      setDraft({mode: 'reply', key});
                      setDraftText('');
                    }}
                  >
                    <CornerDownRight size={12} /> {t('reply')}
                  </button>
                )}
                {comment.isMine && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                    onClick={() => {
                      setDraft({mode: 'edit', key});
                      setDraftText(comment.content);
                    }}
                  >
                    <Pencil size={12} /> {t('edit')}
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                    onClick={() => setDeleting({comment, key})}
                  >
                    <Trash2 size={12} /> {t('delete')}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {!isReply && (
          <ListMotion as="ul" ids={replies.map((reply) => keyOf.get(reply)!)}>
            {replies.map((reply) => renderComment(reply, true))}
            {replying && <li className="mt-3 border-l border-[var(--border-subtle)] pl-3">{renderEditor(() => setDraft(null))}</li>}
          </ListMotion>
        )}
      </li>
    );
  };

  return (
    <section className="surface rounded-xl p-4 md:p-6">
      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
        <MessageSquare size={16} strokeWidth={1.75} />
        {t('title', {count: data?.total ?? 0})}
      </h3>

      {canComment && (
        <div className="mb-2 space-y-2">
          <Textarea
            value={newText}
            maxLength={MAX_LENGTH}
            rows={3}
            onChange={(event) => setNewText(event.target.value)}
            placeholder={t('placeholder')}
          />
          <div className="flex items-center justify-between text-xs text-[var(--text-tertiary)]">
            <span>
              {newText.length}/{MAX_LENGTH}
            </span>
            <Button size="sm" variant="primary" onClick={() => void submitNew()} loading={busy && !draft} disabled={busy || !newText.trim()}>
              {t('submit')}
            </Button>
          </div>
        </div>
      )}

      {isInitialLoading ? (
        <div className="space-y-3 py-3" role="status" aria-label={t('loading')}>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <ListMotion
          as="ul"
          ids={comments.map((comment) => keyOf.get(comment)!)}
          scope={String(data?.pages)}
          reveal
          className="divide-y divide-[var(--border-subtle)]"
          whenEmpty={<p className="motion-fade-in text-sm text-[var(--text-tertiary)]">{t('empty')}</p>}
        >
          {comments.map((comment) => renderComment(comment, false))}
        </ListMotion>
      )}

      {data?.hasMore && (
        <div className="mt-3 flex justify-center">
          <Button
            size="sm"
            variant="ghost"
            loading={isLoading && pages > data.pages}
            // After a failed attempt the page is already asked for, so only the request has to be repeated.
            onClick={() => (pages > data.pages ? void reload() : setPages(pages + 1))}
          >
            {t('loadMore')}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('deleteTitle')}
        message={t('deleteMessage')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}
