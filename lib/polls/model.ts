import type {Poll, PollOption, PollStatus, PollSummary, PollVote} from './types';
import {POLL_STATUSES} from './types';

type RawObject = Record<string, unknown>;

export const MAX_POLL_OPTIONS = 50;
export const MAX_QUESTION_LENGTH = 500;
export const MAX_OPTION_LENGTH = 255;
export const MIN_MAX_CHOICES = 2;

const asObject = (value: unknown): RawObject =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RawObject) : {};

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

const asNullableString = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

const asNullableNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const asStatus = (value: unknown): PollStatus =>
  POLL_STATUSES.includes(value as PollStatus) ? (value as PollStatus) : 'DRAFT';

/** Some answers come wrapped in `{data: …}` — unwrap one level when the expected shape is not on top. */
const unwrap = (payload: unknown, probe: string): RawObject => {
  const top = asObject(payload);
  if (probe in top) return top;
  const inner = asObject(top.data);
  return probe in inner ? inner : top;
};

const normalizeVote = (raw: unknown): PollVote => {
  const vote = asObject(raw);
  return {
    id: asString(vote.voteid ?? vote.id),
    userId: asNullableString(vote.userid ?? vote.user_id),
    name: asNullableString(vote.name),
    isUserDeleted: vote.isuserdeleted === true
  };
};

const normalizeOption = (raw: unknown, index: number): PollOption => {
  const option = asObject(raw);
  return {
    id: asString(option.id),
    text: asString(option.text),
    position: asNullableNumber(option.position) ?? index,
    votes: Array.isArray(option.votes) ? option.votes.map(normalizeVote) : []
  };
};

const byPosition = <T extends {position: number}>(options: T[]): T[] =>
  [...options].sort((a, b) => a.position - b.position);

const normalizeSummary = (poll: RawObject): PollSummary => ({
  id: asString(poll.id),
  groupId: asString(poll.group_id),
  createdBy: asNullableString(poll.created_by),
  question: asString(poll.question),
  status: asStatus(poll.status),
  allowMultiple: poll.allow_multiple === true,
  maxChoices: asNullableNumber(poll.max_choices),
  isAnonymous: poll.is_anonymous === true,
  showResultsBeforeClose: poll.show_results_before_close === true,
  closedAt: asNullableString(poll.closed_at),
  createdAt: asString(poll.created_at),
  optionCount: asNullableNumber(poll.option_count) ?? (Array.isArray(poll.options) ? poll.options.length : 0)
});

/** The `/v1/poll/get` answer; the options come back sorted by `position`. */
export function normalizePoll(payload: unknown): Poll {
  const poll = unwrap(payload, 'question');
  const options = byPosition(Array.isArray(poll.options) ? poll.options.map(normalizeOption) : []);
  return {
    ...normalizeSummary(poll),
    optionCount: options.length,
    options,
    totalVoters: asNullableNumber(poll.total_voters),
    hasVoted: poll.has_voted === true
  };
}

/** The `/v1/poll/list` answer (`{data: [...]}`, newest first). */
export function normalizePollList(payload: unknown): PollSummary[] {
  const top = asObject(payload);
  const list = Array.isArray(payload) ? payload : Array.isArray(top.data) ? top.data : [];
  return list.map((item) => normalizeSummary(asObject(item))).filter((poll) => poll.id);
}

/**
 * The displayable (Hungarian) text of a failed poll/vote answer body. The services raise `errorhandel`
 * exceptions that carry a `client_message`; it may sit on the body itself or inside `detail`.
 */
export function readClientMessage(body: unknown): string | null {
  const top = asObject(body);
  const candidates = [top.client_message, asObject(top.detail).client_message];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return null;
}

// ─── Results ────────────────────────────────────────────────────────

/**
 * The server only sends the votes for a `CLOSED` poll, or an `ACTIVE` one with `show_results_before_close`.
 * Anywhere else an empty `votes` list means "hidden", never "nobody voted".
 */
export function areResultsVisible(poll: Pick<Poll, 'status' | 'showResultsBeforeClose'>): boolean {
  return poll.status === 'CLOSED' || (poll.status === 'ACTIVE' && poll.showResultsBeforeClose);
}

export const voteCount = (option: Pick<PollOption, 'votes'>): number => option.votes.length;

export const totalVotes = (poll: Pick<Poll, 'options'>): number =>
  poll.options.reduce((sum, option) => sum + voteCount(option), 0);

/** Share of the participants (not of the votes — with multiple choice those add up to more than 100%). */
export function voteShare(option: Pick<PollOption, 'votes'>, totalVoters: number | null): number {
  if (!totalVoters) return 0;
  return Math.round((voteCount(option) / totalVoters) * 100);
}

// ─── Rules ──────────────────────────────────────────────────────────

export type SelectionError = 'empty' | 'single' | 'too_many' | 'duplicate' | 'unknown_option';

type SelectionRules = {
  allowMultiple: boolean;
  maxChoices: number | null;
  options: Array<{id: string}>;
};

/** Mirrors the server's `/v1/vote/cast` checks, so the button can explain itself before the round trip. */
export function validateSelection(poll: SelectionRules, optionIds: string[]): SelectionError | null {
  if (optionIds.length === 0) return 'empty';
  if (new Set(optionIds).size !== optionIds.length) return 'duplicate';
  const known = new Set(poll.options.map((option) => option.id));
  if (optionIds.some((id) => !known.has(id))) return 'unknown_option';
  if (!poll.allowMultiple) return optionIds.length === 1 ? null : 'single';
  if (poll.maxChoices !== null && optionIds.length > poll.maxChoices) return 'too_many';
  return null;
}

export type ActivationBlocker = 'not_draft' | 'min_options' | 'max_choices';

/** Why `/v1/poll/activate` would refuse this poll, or `null` when it may go. */
export function activationBlocker(
  poll: Pick<Poll, 'status' | 'maxChoices'> & {options: unknown[]}
): ActivationBlocker | null {
  if (poll.status !== 'DRAFT') return 'not_draft';
  if (poll.options.length < 2) return 'min_options';
  if (poll.maxChoices !== null && poll.maxChoices > poll.options.length) return 'max_choices';
  return null;
}

export interface PollSettings {
  question: string;
  allowMultiple: boolean;
  maxChoices: number | null;
  isAnonymous: boolean;
  showResultsBeforeClose: boolean;
}

/**
 * The `/v1/poll/modify` fields that differ from `poll` — only what changed, and only what the status allows
 * (`DRAFT`: everything, `ACTIVE`: `show_results_before_close`, `CLOSED`: nothing). A `null` there means
 * "unchanged", so dropping the `max_choices` limit (also by turning `allow_multiple` off) is `clear_max_choices`.
 */
export function diffPollSettings(poll: PollSummary, next: PollSettings): Record<string, string | number | boolean> {
  const changes: Record<string, string | number | boolean> = {};
  if (poll.status === 'CLOSED') return changes;
  if (next.showResultsBeforeClose !== poll.showResultsBeforeClose) {
    changes.show_results_before_close = next.showResultsBeforeClose;
  }
  if (poll.status !== 'DRAFT') return changes;

  const question = next.question.trim();
  if (question !== poll.question) changes.question = question;
  if (next.allowMultiple !== poll.allowMultiple) changes.allow_multiple = next.allowMultiple;
  const maxChoices = next.allowMultiple ? next.maxChoices : null;
  if (maxChoices !== poll.maxChoices) {
    if (maxChoices === null) changes.clear_max_choices = true;
    else changes.max_choices = maxChoices;
  }
  if (next.isAnonymous !== poll.isAnonymous) changes.is_anonymous = next.isAnonymous;
  return changes;
}

/** `''` → no limit (`null`); a whole number ≥ 2 → that; anything else → `undefined` (invalid). */
export function parseMaxChoices(raw: string): number | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return parsed >= MIN_MAX_CHOICES ? parsed : undefined;
}
