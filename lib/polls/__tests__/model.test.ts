import {describe, expect, it} from 'vitest';
import {
  activationBlocker,
  areResultsVisible,
  diffPollSettings,
  normalizePoll,
  normalizePollList,
  parseMaxChoices,
  readClientMessage,
  totalVotes,
  validateSelection,
  voteShare
} from '../model';
import type {PollSummary} from '../types';

const rawPoll = {
  id: 'p1',
  group_id: 'g1',
  created_by: null,
  question: 'Hol legyen a buli?',
  status: 'CLOSED',
  allow_multiple: true,
  max_choices: 2,
  is_anonymous: false,
  show_results_before_close: false,
  closed_at: '2026-10-01T10:00:00Z',
  created_at: '2026-09-30T10:00:00Z',
  options: [
    {id: 'o2', text: 'Kert', position: 1, votes: [{voteid: 'v2', userid: 'u1', name: 'Kiss Anna', isuserdeleted: false}]},
    {
      id: 'o1',
      text: 'Terem',
      position: 0,
      votes: [
        {voteid: 'v1', userid: 'u1', name: 'Kiss Anna', isuserdeleted: false},
        {voteid: 'v3', userid: null, name: null, isuserdeleted: true}
      ]
    }
  ],
  total_voters: 2,
  has_voted: true
};

const summary = (over: Partial<PollSummary> = {}): PollSummary => ({
  id: 'p1',
  groupId: 'g1',
  createdBy: 'u1',
  question: 'Kérdés',
  status: 'DRAFT',
  allowMultiple: false,
  maxChoices: null,
  isAnonymous: false,
  showResultsBeforeClose: false,
  closedAt: null,
  createdAt: '',
  optionCount: 0,
  ...over
});

const settings = (poll: PollSummary) => ({
  question: poll.question,
  allowMultiple: poll.allowMultiple,
  maxChoices: poll.maxChoices,
  isAnonymous: poll.isAnonymous,
  showResultsBeforeClose: poll.showResultsBeforeClose
});

describe('normalizePoll', () => {
  it('maps the get answer and sorts the options by position', () => {
    const poll = normalizePoll(rawPoll);
    expect(poll).toMatchObject({
      id: 'p1',
      createdBy: null,
      status: 'CLOSED',
      allowMultiple: true,
      maxChoices: 2,
      totalVoters: 2,
      hasVoted: true,
      optionCount: 2
    });
    expect(poll.options.map((option) => option.id)).toEqual(['o1', 'o2']);
    expect(poll.options[0].votes[0]).toEqual({id: 'v1', userId: 'u1', name: 'Kiss Anna', isUserDeleted: false});
    expect(poll.options[0].votes[1]).toEqual({id: 'v3', userId: null, name: null, isUserDeleted: true});
  });

  it('accepts the answer wrapped in data and keeps hidden results as null', () => {
    const poll = normalizePoll({data: {...rawPoll, status: 'ACTIVE', total_voters: null}});
    expect(poll.question).toBe('Hol legyen a buli?');
    expect(poll.totalVoters).toBeNull();
  });

  it('falls back to DRAFT for an unknown status', () => {
    expect(normalizePoll({...rawPoll, status: 'WEIRD'}).status).toBe('DRAFT');
  });
});

describe('normalizePollList', () => {
  it('reads data[] with option_count and drops entries without an id', () => {
    const list = normalizePollList({data: [{id: 'p1', question: 'A', status: 'ACTIVE', option_count: 3}, {question: 'x'}]});
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({id: 'p1', status: 'ACTIVE', optionCount: 3});
  });
});

describe('results', () => {
  it('is visible when closed, or active with early results', () => {
    expect(areResultsVisible({status: 'CLOSED', showResultsBeforeClose: false})).toBe(true);
    expect(areResultsVisible({status: 'ACTIVE', showResultsBeforeClose: true})).toBe(true);
    expect(areResultsVisible({status: 'ACTIVE', showResultsBeforeClose: false})).toBe(false);
    expect(areResultsVisible({status: 'DRAFT', showResultsBeforeClose: true})).toBe(false);
  });

  it('counts votes, and shares are of the participants', () => {
    const poll = normalizePoll(rawPoll);
    expect(totalVotes(poll)).toBe(3);
    expect(voteShare(poll.options[0], poll.totalVoters)).toBe(100);
    expect(voteShare(poll.options[1], poll.totalVoters)).toBe(50);
    expect(voteShare(poll.options[1], null)).toBe(0);
  });
});

describe('validateSelection', () => {
  const options = [{id: 'a'}, {id: 'b'}, {id: 'c'}];

  it('wants exactly one option for a single-choice poll', () => {
    const rules = {allowMultiple: false, maxChoices: null, options};
    expect(validateSelection(rules, [])).toBe('empty');
    expect(validateSelection(rules, ['a'])).toBeNull();
    expect(validateSelection(rules, ['a', 'b'])).toBe('single');
  });

  it('caps a multiple-choice poll at max_choices, and not at all without one', () => {
    expect(validateSelection({allowMultiple: true, maxChoices: 2, options}, ['a', 'b', 'c'])).toBe('too_many');
    expect(validateSelection({allowMultiple: true, maxChoices: 2, options}, ['a', 'b'])).toBeNull();
    expect(validateSelection({allowMultiple: true, maxChoices: null, options}, ['a', 'b', 'c'])).toBeNull();
  });

  it('refuses duplicates and options of another poll', () => {
    const rules = {allowMultiple: true, maxChoices: null, options};
    expect(validateSelection(rules, ['a', 'a'])).toBe('duplicate');
    expect(validateSelection(rules, ['x'])).toBe('unknown_option');
  });
});

describe('activationBlocker', () => {
  it('needs a draft with at least two options and a max_choices within the option count', () => {
    expect(activationBlocker({status: 'ACTIVE', maxChoices: null, options: [1, 2]})).toBe('not_draft');
    expect(activationBlocker({status: 'DRAFT', maxChoices: null, options: [1]})).toBe('min_options');
    expect(activationBlocker({status: 'DRAFT', maxChoices: 3, options: [1, 2]})).toBe('max_choices');
    expect(activationBlocker({status: 'DRAFT', maxChoices: 2, options: [1, 2]})).toBeNull();
  });
});

describe('diffPollSettings', () => {
  it('sends nothing when nothing changed', () => {
    const poll = summary();
    expect(diffPollSettings(poll, settings(poll))).toEqual({});
  });

  it('sends only the changed fields of a draft, the question trimmed', () => {
    const poll = summary();
    expect(diffPollSettings(poll, {...settings(poll), question: '  Új kérdés ', isAnonymous: true})).toEqual({
      question: 'Új kérdés',
      is_anonymous: true
    });
  });

  it('drops the max_choices limit with clear_max_choices, also when multiple choice is turned off', () => {
    const poll = summary({allowMultiple: true, maxChoices: 3});
    expect(diffPollSettings(poll, {...settings(poll), maxChoices: null})).toEqual({clear_max_choices: true});
    expect(diffPollSettings(poll, {...settings(poll), allowMultiple: false})).toEqual({
      allow_multiple: false,
      clear_max_choices: true
    });
    expect(diffPollSettings(poll, {...settings(poll), maxChoices: 4})).toEqual({max_choices: 4});
  });

  it('only lets show_results_before_close through for an active poll, nothing for a closed one', () => {
    const active = summary({status: 'ACTIVE'});
    expect(
      diffPollSettings(active, {...settings(active), question: 'Más', showResultsBeforeClose: true})
    ).toEqual({show_results_before_close: true});
    const closed = summary({status: 'CLOSED'});
    expect(diffPollSettings(closed, {...settings(closed), showResultsBeforeClose: true})).toEqual({});
  });
});

describe('parseMaxChoices', () => {
  it('reads empty as no limit and refuses anything under 2', () => {
    expect(parseMaxChoices('')).toBeNull();
    expect(parseMaxChoices(' 3 ')).toBe(3);
    expect(parseMaxChoices('1')).toBeUndefined();
    expect(parseMaxChoices('2.5')).toBeUndefined();
    expect(parseMaxChoices('abc')).toBeUndefined();
  });
});

describe('readClientMessage', () => {
  it('finds the displayable message on the body or inside detail', () => {
    expect(readClientMessage({client_message: 'Erre a szavazásra már szavaztál.'})).toBe('Erre a szavazásra már szavaztál.');
    expect(readClientMessage({detail: {client_message: ' Lezárt szavazás. '}})).toBe('Lezárt szavazás.');
    expect(readClientMessage({detail: 'poll.closed'})).toBeNull();
    expect(readClientMessage(undefined)).toBeNull();
  });
});
