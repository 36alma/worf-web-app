// @vitest-environment jsdom
import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useEventResponses} from '../useEventResponses';

const mocks = vi.hoisted(() => ({worfFetch: vi.fn(), getGroupMembers: vi.fn(), toast: {error: vi.fn()}}));
vi.mock('../../utils/worfCalendarClient', () => ({worfFetch: mocks.worfFetch}));
vi.mock('@/lib/api/groups', () => ({getGroupMembers: mocks.getGroupMembers}));
vi.mock('react-hot-toast', () => ({default: mocks.toast}));

const EVENT = '/v1/group/calendar/event/';
const messages = {rsvpSaved: 'saved', inviteSent: 'sent', attendanceSaved: 'marked', alreadyInvited: 'already'};
const failure = (status: number, message = 'why') => Object.assign(new Error(message), {status});
const row = {user_id: 'u1', user_full_name: 'Anna', is_me: true, invitation_status: 'PENDING', rsvp_status: 'MAYBE', attended: true};

describe('useEventResponses', () => {
  let answers: Record<string, unknown>;
  const sent = (path: string) =>
    mocks.worfFetch.mock.calls.map(([options]) => options as {path: string; body: object}).filter((options) => options.path === EVENT + path);

  beforeEach(() => {
    answers = {'participants/get': {event_participants: [row, {user_id: 'u2', rsvp_status: 'nonsense'}]}};
    mocks.worfFetch.mockReset().mockImplementation(async ({path}: {path: string}) => {
      const answer = answers[path.slice(EVENT.length)] ?? {};
      if (answer instanceof Error) throw answer;
      return answer;
    });
    mocks.getGroupMembers.mockReset().mockResolvedValue({data: {users: [{user_id: 'u3', full_name: 'Béla'}]}});
    mocks.toast.error.mockReset();
  });
  afterEach(cleanup);

  const render = async (over: {eventId?: string | null; enabled?: boolean; canInvite?: boolean; canRsvp?: boolean} = {}) => {
    const view = renderHook(
      (props) => useEventResponses({
        groupId: 'g', locale: 'hu', eventId: 'e', enabled: true, canRsvp: true, canInvite: true, canReadAttendance: true, messages, ...props
      }),
      {initialProps: over}
    );
    await waitFor(() => expect(view.result.current.isLoading).toBe(false));
    return view;
  };

  it('shows the people of the event and the answer of the user', async () => {
    const {result} = await render();
    expect(result.current.participants).toEqual([
      {userId: 'u1', name: 'Anna', isMe: true, invitation: 'PENDING', rsvp: 'MAYBE', attended: true},
      {userId: 'u2', name: '', isMe: false, invitation: null, rsvp: null, attended: null}
    ]);
    expect(result.current).toMatchObject({myStatus: 'MAYBE', hasPendingInvite: true});
    await waitFor(() => expect(result.current.members).toHaveLength(1));
  });

  it.each([{enabled: false}, {eventId: null}])('asks for nothing with %j', async (over) => {
    const {result} = await render(over);
    expect(mocks.worfFetch).not.toHaveBeenCalled();
    expect(result.current.participants).toEqual([]);
  });

  it('asks for the members only of those who may invite', async () => {
    await render({canInvite: false});
    expect(mocks.getGroupMembers).not.toHaveBeenCalled();
  });

  it('puts the older lists together by name when the server has no common one', async () => {
    answers = {
      'participants/get': failure(404),
      'invite/get': {data: {event_invitations: [{invited_user_id: 'x1', invited_user_full_name: 'Anna', status: 'ACCEPTED'}]}},
      'rsvp/get': {event_rsvps: [{user_id: 'y1', user_full_name: ' anna ', status: 'GOING'}, {user_id: 'y2', status: 'MAYBE'}]},
      'attendance/get': {event_attendances: [{user_id: 'z1', user_full_name: 'Anna', attended: false}]}
    };
    const {result} = await render();
    expect(result.current.participants).toEqual([
      {userId: 'x1', name: 'Anna', isMe: false, invitation: 'ACCEPTED', rsvp: 'GOING', attended: false},
      {userId: 'y2', name: '', isMe: false, invitation: null, rsvp: 'MAYBE', attended: null}
    ]);
  });

  it('shows what it may of the older lists', async () => {
    answers = {'participants/get': failure(422), 'invite/get': failure(403), 'attendance/get': null, 'rsvp/get': {event_rsvps: [{user_id: 'y'}]}};
    const {result} = await render({canRsvp: false});
    expect(result.current.participants).toEqual([]);
    expect(sent('rsvp/get')).toEqual([]);
  });

  it('does not take a failing server for an older one', async () => {
    answers = {'participants/get': failure(500)};
    const {result} = await render();
    expect(result.current.participants).toEqual([]);
    expect(sent('rsvp/get')).toEqual([]);
  });

  it('saves the answer of the user', async () => {
    const {result} = await render();
    await act(() => result.current.setRsvp('GOING'));
    expect(sent('rsvp/set')[0]).toMatchObject({body: {group_id: 'g', group_calendar_event_id: 'e', status: 'GOING'}, successMessage: 'saved'});
    expect(result.current).toMatchObject({myStatus: 'GOING', isBusy: false});
  });

  it.each([[true, 'ACCEPTED', 'GOING'], [false, 'DECLINED', 'NOT_GOING']])('answers an invitation (%s)', async (accept, status, rsvp) => {
    const {result} = await render();
    await act(() => result.current.respondToInvitation(accept));
    expect(sent('invite/respond')[0].body).toMatchObject({status});
    expect(result.current.myStatus).toBe(rsvp);
  });

  it('keeps the old answer when the new one is not saved', async () => {
    answers['rsvp/set'] = failure(500);
    const {result} = await render();
    await act(() => result.current.setRsvp('GOING'));
    expect(result.current).toMatchObject({myStatus: 'MAYBE', isBusy: false});
  });

  it('invites a member, or tells why not', async () => {
    const {result} = await render();
    await act(() => result.current.invite('u3'));
    expect(sent('invite/create')[0].body).toMatchObject({invited_user_id: 'u3'});
    expect(sent('participants/get')).toHaveLength(2);
    answers['invite/create'] = failure(409);
    await act(() => result.current.invite('u3'));
    answers['invite/create'] = failure(403, 'forbidden');
    await act(() => result.current.invite('u3'));
    expect(mocks.toast.error.mock.calls).toEqual([['already'], ['forbidden']]);
  });

  it('marks who was there', async () => {
    const {result} = await render();
    await act(() => result.current.markAttendance('u1', false));
    expect(sent('attendance/mark')[0].body).toMatchObject({user_id: 'u1', attended: false});
  });
});
