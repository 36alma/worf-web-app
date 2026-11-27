import apiClient from './client';
import type {PollStatus} from '@/lib/polls/types';

/**
 * NOTE: Poll and vote endpoints are group-only (`group_id`, opaque or plain UUID). `poll_id`, `option_id` and
 * `user_id` are plain UUID strings. The bodies are `extra="forbid"` — never send a field the backend does not know.
 * Lifecycle: `DRAFT` → `activate` → `ACTIVE` → `close` → `CLOSED`.
 */

/** Newest first, without options (only `option_count`) — the details need {@link getPoll}. */
export const listPolls = (data: {group_id: string; status?: PollStatus; limit?: number; offset?: number}) =>
  apiClient.post('/v1/poll/list', data);

/**
 * The results (`options[].votes`, `total_voters`) are only filled when the poll is `CLOSED`, or `ACTIVE` with
 * `show_results_before_close`. Otherwise `votes` is empty and `total_voters` is `null` — hidden, not zero.
 */
export const getPoll = (data: {group_id: string; poll_id: string}) => apiClient.post('/v1/poll/get', data);

/** `max_choices` (≥ 2) only together with `allow_multiple`. Answers `{poll_id}`; the poll starts as `DRAFT`. */
export const createPoll = (data: {
  group_id: string;
  question: string;
  /** At most 50, each 1–255 chars. */
  options?: string[];
  allow_multiple?: boolean;
  max_choices?: number;
  is_anonymous?: boolean;
  show_results_before_close?: boolean;
}) => apiClient.post('/v1/poll/create', data);

/**
 * `DRAFT`: every field; `ACTIVE`: only `show_results_before_close`; `CLOSED`: nothing.
 * A `null`/missing field means "unchanged" — dropping the `max_choices` limit needs `clear_max_choices: true`.
 */
export const modifyPoll = (data: {
  group_id: string;
  poll_id: string;
  question?: string;
  allow_multiple?: boolean;
  max_choices?: number;
  clear_max_choices?: boolean;
  is_anonymous?: boolean;
  show_results_before_close?: boolean;
}) => apiClient.post('/v1/poll/modify', data);

/** Needs at least 2 options and `max_choices` ≤ the option count. Notifies the group members. */
export const activatePoll = (data: {group_id: string; poll_id: string}) => apiClient.post('/v1/poll/activate', data);

/** Notifies the group members; the results become visible. */
export const closePoll = (data: {group_id: string; poll_id: string}) => apiClient.post('/v1/poll/close', data);

/** Takes the votes with it — always confirm first. */
export const deletePoll = (data: {group_id: string; poll_id: string}) => apiClient.post('/v1/poll/delete', data);

/** Options can only change while the poll is `DRAFT`. */
export const addPollOption = (data: {group_id: string; poll_id: string; text: string}) =>
  apiClient.post('/v1/poll/option/add', data);

export const modifyPollOption = (data: {group_id: string; poll_id: string; option_id: string; text: string}) =>
  apiClient.post('/v1/poll/option/modify', data);

/** `option_ids` is the full list of the poll's options in the new order. */
export const reorderPollOptions = (data: {group_id: string; poll_id: string; option_ids: string[]}) =>
  apiClient.post('/v1/poll/option/reorder', data);

export const deletePollOption = (data: {group_id: string; poll_id: string; option_id: string}) =>
  apiClient.post('/v1/poll/option/delete', data);

/**
 * Logged-in vote (`group.poll.vote`). One vote per user per poll — final, cannot be changed or taken back.
 * Single choice: exactly 1 option; multiple: at most `max_choices` (no upper limit when it is unset).
 * The session's `Bearer` is added by /api/proxy (the backend reads it from the body only).
 */
export const castVote = (data: {group_id: string; poll_id: string; option_ids: string[]}) =>
  apiClient.post('/v1/vote/cast', data);
