/** Render smoke tests: the results show what the server sent, hidden results never read as "no votes". */
import type {ReactNode} from 'react';
import {describe, expect, it, vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/hu.json';
import type {GroupUser} from '@/components/groups/tasks/types';
import {normalizePoll} from '@/lib/polls/model';
import PollBallot from '../PollBallot';
import PollResults from '../PollResults';

vi.mock('@/lib/api/polls', () => ({}));

const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="hu" messages={messages}>
      {node}
    </NextIntlClientProvider>
  );

const members: GroupUser[] = [{user_id: 'u-anna', full_name: 'Kiss Anna', email: 'anna@example.com', username: 'anna'}];

const poll = (over: Record<string, unknown> = {}) =>
  normalizePoll({
    id: 'p1',
    question: 'Hol legyen a buli?',
    status: 'CLOSED',
    allow_multiple: false,
    is_anonymous: false,
    options: [
      {id: 'o1', text: 'Terem', position: 0, votes: [{voteid: 'v1', userid: 'u-anna', isuserdeleted: false}]},
      {id: 'o2', text: 'Kert', position: 1, votes: []}
    ],
    total_voters: 1,
    ...over
  });

describe('PollResults', () => {
  it('shows each option with its count and share', () => {
    const html = render(<PollResults poll={poll()} members={members} />);
    expect(html).toContain('Terem');
    expect(html).toContain('1 szavazat · 100%');
    expect(html).toContain('0 szavazat · 0%');
    expect(html).toContain('1 résztvevő');
    expect(html).toContain('Szavazók');
  });

  it('offers no voter list for an anonymous poll and says why', () => {
    const anonymous = poll({
      is_anonymous: true,
      options: [{id: 'o1', text: 'Terem', position: 0, votes: [{voteid: 'v1', userid: null, isuserdeleted: false}]}]
    });
    const html = render(<PollResults poll={anonymous} members={members} />);
    expect(html).not.toContain('>Szavazók<');
    expect(html).toContain(messages.polls.results.anonymous_note);
  });
});

describe('PollBallot', () => {
  it('uses radios for a single choice and states the rule', () => {
    const html = render(
      <PollBallot allowMultiple={false} maxChoices={null} options={[{id: 'a', text: 'A'}, {id: 'b', text: 'B'}]} onSubmit={async () => undefined} />
    );
    expect(html).toContain('type="radio"');
    expect(html).toContain(messages.polls.ballot.single_hint);
    expect(html).toContain(messages.polls.ballot.final_warning);
  });

  it('uses checkboxes with the max_choices counter for a multiple choice', () => {
    const html = render(
      <PollBallot allowMultiple maxChoices={2} options={[{id: 'a', text: 'A'}, {id: 'b', text: 'B'}, {id: 'c', text: 'C'}]} onSubmit={async () => undefined} />
    );
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('0 / 2 kiválasztva');
  });
});
