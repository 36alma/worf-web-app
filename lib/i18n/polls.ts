import {useTranslations} from 'next-intl';
import {readClientMessage} from '@/lib/polls/model';

export type PollTranslations = ReturnType<typeof useTranslations<'polls'>>;

/** `t` is scoped to the `polls` namespace (`useTranslations('polls')`) — keys below are relative. */
export function translatePollStatus(t: PollTranslations, status: string): string {
  const key = `status_enum.${status}`;
  return t.has(key as any) ? t(key as any) : status;
}

/**
 * The message to show for a failed poll/vote call. Most specific first:
 * the backend's `client_message` → the HTTP status (`errors.api.<status>`) → the caller's fallback.
 */
export function translatePollApiError(
  t: PollTranslations,
  error: unknown,
  fallbackKey: Parameters<PollTranslations>[0] = 'errors.default'
): string {
  const response = (error as {response?: {status?: number; data?: unknown}} | undefined)?.response;
  const message = readClientMessage(response?.data);
  if (message) return message;

  const statusKey = `errors.api.${response?.status}`;
  if (response?.status && t.has(statusKey as any)) return t(statusKey as any);

  return t(fallbackKey);
}
