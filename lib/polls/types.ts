export type PollStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

export const POLL_STATUSES: PollStatus[] = ['DRAFT', 'ACTIVE', 'CLOSED'];

export interface PollVote {
  id: string;
  /** `null` for an anonymous poll and for a deleted user. */
  userId: string | null;
  /** The voter's display name as the server sends it; `null` for an anonymous poll and for a deleted user. */
  name: string | null;
  isUserDeleted: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  position: number;
  votes: PollVote[];
}

export interface PollSummary {
  id: string;
  groupId: string;
  /** `null` when the creator was deleted. */
  createdBy: string | null;
  question: string;
  status: PollStatus;
  allowMultiple: boolean;
  maxChoices: number | null;
  isAnonymous: boolean;
  showResultsBeforeClose: boolean;
  closedAt: string | null;
  createdAt: string;
  optionCount: number;
}

export interface Poll extends PollSummary {
  options: PollOption[];
  /** Number of participations, `null` while the results are hidden. */
  totalVoters: number | null;
  /** Whether the caller has voted. */
  hasVoted: boolean;
}

