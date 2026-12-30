// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {buildImportAgendaPayload, htmlToPlainText, plainTextToHtml, proposalAgendaToEditable} from '../importAgenda';
import {formatDateTime, fromLocalInput, toLocalInput} from '../minutesDates';
import {minutesKey} from '../types';
import {CANDIDATE_LIMIT, useCandidateSearch} from '../useCandidateSearch';
import {useMinuteTakerCandidates} from '../useMinuteTakerCandidates';
import {parseWitnessCandidates, useWitnessCandidates} from '../useWitnessCandidates';

const api = vi.hoisted(() => ({listMinuteTakerCandidates: vi.fn(), listWitnessCandidates: vi.fn()}));
vi.mock('@/lib/api/minutes', () => api);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the agenda of an import', () => {
  it('becomes HTML that cannot carry tags of its own', () => {
    expect(plainTextToHtml('a <b> & "c"\nd\n\n\n  e \n\n')).toBe('<p>a &lt;b&gt; &amp; &quot;c&quot;<br>d</p><p>e</p>');
  });
  it('is the same text again when it goes back', () => {
    const text = 'a <b> &amp; "c"\nd\n\ne';
    expect(htmlToPlainText(plainTextToHtml(text))).toBe(text);
    expect(htmlToPlainText('<ul><li>x</li><li>y&nbsp;z</li></ul>')).toBe('x\n\ny z');
  });
  it('keeps what was formatted already, and sends both forms', () => {
    const items = proposalAgendaToEditable([{title: 'A', content: 'x'}, {title: 'B', content_html: '<p><b>y</b></p>'}, {title: 'C'}] as never);
    expect(buildImportAgendaPayload(items)).toEqual([
      {title: 'A', content: 'x', content_html: '<p>x</p>'},
      {title: 'B', content: 'y', content_html: '<p><b>y</b></p>'},
      {title: 'C', content: '', content_html: undefined}
    ]);
    expect(buildImportAgendaPayload([{title: 'D'}] as never)[0].content).toBe('');
  });
});

describe('dates of the minutes', () => {
  it('are edited in local time', () => {
    expect(toLocalInput('2026-01-05T08:03:00Z')).toBe('2026-01-05T09:03');
    expect(fromLocalInput('2026-01-05T09:03')).toBe('2026-01-05T08:03:00.000Z');
    expect([toLocalInput(null), toLocalInput('x'), fromLocalInput('x')]).toEqual(['', '', 'x']);
  });
  it('show a dash when missing', () => {
    expect([formatDateTime(null, 'hu'), formatDateTime('x', 'hu')]).toEqual(['—', '—']);
    expect(formatDateTime('2026-01-05T08:03:00Z', 'hu')).toContain('9:03');
  });
});

describe('useCandidateSearch', () => {
  beforeEach(() => vi.useFakeTimers());
  const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('asks for the text once the typing has stopped', async () => {
    const fetcher = vi.fn(async (query: string) => [query]);
    const {result, rerender} = renderHook((query: string) => useCandidateSearch('s', fetcher, {query}), {initialProps: ''});
    expect(result.current).toMatchObject({loading: true, loaded: false});
    await settle();
    rerender('a');
    await settle(200);
    rerender(' ab ');
    await settle(250);
    expect(fetcher.mock.calls).toEqual([[''], ['ab']]);
    expect(result.current).toMatchObject({candidates: ['ab'], loading: false, loaded: true, failed: false, truncated: false});
  });

  it('says when it failed, and can ask again', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('403')).mockResolvedValue(Array(CANDIDATE_LIMIT).fill('x'));
    const {result} = renderHook(() => useCandidateSearch('s', fetcher));
    await settle();
    expect(result.current).toMatchObject({candidates: [], failed: true, loaded: true});
    act(() => result.current.reload());
    await settle();
    expect(result.current).toMatchObject({failed: false, truncated: true});
  });

  it('ignores the late answer to an earlier question', async () => {
    let finishFirst: (value: string[]) => void = () => {};
    const fetcher = vi.fn().mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve))).mockResolvedValue(['second']);
    const {result, rerender} = renderHook((scope: string) => useCandidateSearch(scope, fetcher), {initialProps: 'one'});
    rerender('two');
    await settle();
    finishFirst(['first']);
    await settle();
    expect(result.current.candidates).toEqual(['second']);
  });

  it('forgets the list when switched off', async () => {
    const {result, rerender} = renderHook((enabled: boolean) => useCandidateSearch('s', async () => ['x'], {enabled}), {initialProps: true});
    await settle();
    rerender(false);
    expect(result.current).toMatchObject({candidates: [], loaded: false});
  });
});

describe('candidates of a record', () => {
  beforeEach(() => {
    const answer = {data: {candidates: [{user_id: 'u', full_name: 'Anna'}, null, {user_id: ' '}]}};
    api.listMinuteTakerCandidates.mockReset().mockResolvedValue(answer);
    api.listWitnessCandidates.mockReset().mockResolvedValue(answer);
  });

  it('are asked for with the record, if there is one', async () => {
    const takers = renderHook(() => useMinuteTakerCandidates('g', undefined));
    const witnesses = renderHook(() => useWitnessCandidates('g', 'm', {query: 'an'}));
    await waitFor(() => expect(takers.result.current.candidates).toEqual([{user_id: 'u', username: null, full_name: 'Anna'}]));
    await waitFor(() => expect(witnesses.result.current.candidates).toMatchObject([{user_id: 'u', participant_id: null, participant_role: null}]));
    expect(api.listMinuteTakerCandidates).toHaveBeenCalledWith({group_id: 'g', minutes_id: undefined, query: undefined, limit: 50});
    expect(api.listWitnessCandidates).toHaveBeenCalledWith({group_id: 'g', minutes_id: 'm', query: 'an', limit: 50});
  });
  it('are not asked for without a group, or when switched off', () => {
    renderHook(() => useMinuteTakerCandidates('', undefined));
    renderHook(() => useWitnessCandidates('g', undefined, {enabled: false}));
    expect(api.listMinuteTakerCandidates).not.toHaveBeenCalled();
    expect(api.listWitnessCandidates).not.toHaveBeenCalled();
    expect(parseWitnessCandidates(undefined)).toEqual([]);
  });
});

it('minutesKey tells the versions of a record apart', () => {
  expect(minutesKey({created_at: 'x', version: 1})).not.toBe(minutesKey({created_at: 'x', version: 2}));
});
