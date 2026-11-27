// @vitest-environment jsdom
/** The voter list names the voters from the `name` the server sends — opaque ids never match the member list. */
import {describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/hu.json';
import {normalizePoll} from '@/lib/polls/model';
import PollResults from '../PollResults';

vi.mock('@/lib/api/polls', () => ({}));

// A real `/v1/poll/get` answer: `userid` is re-encrypted per response, so it matches nobody in the member list.
const poll = normalizePoll({
  id: '01a18c2d-c2b4-7209-97ed-d5a24d0a6936',
  group_id: '01a03fa1-f5ca-7aef-8ebf-652d2683915d',
  created_by: 'O9t0Cia3AAfZiylBxaJTGeaUzk70L1crz4zSHkek1No1YCiZl9iLBZlhh0o=',
  question: 'Tesz',
  allow_multiple: false,
  max_choices: null,
  is_anonymous: false,
  show_results_before_close: true,
  status: 'ACTIVE',
  closed_at: null,
  created_at: '2026-10-30T10:39:31.636748+01:00',
  options: [
    {
      id: '01a18c2d-c2b5-7ace-bde4-24fe9b90e96a',
      text: '1',
      position: 1,
      votes: [
        {
          voteid: 'dba7bd86-d94e-480e-a33a-df6062a77beb',
          userid: 'fLkkygprUehfjbPZbO6zZVE8vZ9GfYkuVrJgaM875qbcbxA0cBsh4-KdQIE=',
          name: 'Takács Dávid Nimród',
          isuserdeleted: false
        }
      ]
    },
    {id: '01a18c2d-c2b6-7ae5-81bc-3f0c0ccef8c2', text: '2', position: 2, votes: []}
  ],
  total_voters: 1,
  has_voted: true
});

describe('PollResults voter list', () => {
  it('shows the server-sent name once the voters are opened', () => {
    render(
      <NextIntlClientProvider locale="hu" messages={messages}>
        <PollResults poll={poll} members={[]} />
      </NextIntlClientProvider>
    );

    fireEvent.click(screen.getByRole('button', {name: messages.polls.results.show_voters}));

    expect(screen.getByText('Takács Dávid Nimród')).toBeTruthy();
    expect(screen.queryByText(messages.polls.results.unknown_user)).toBeNull();
  });
});
