import {beforeEach, describe, expect, it, vi} from 'vitest';
import {itSends} from '@/test/apiCalls';

const client = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@/lib/api/client', () => ({default: client}));

import * as api from '../worfCalendar';

const body = {group_id: 'g', group_calendar_id: 'c', group_calendar_event_id: 'e', kind: 'SINGLE', name: 'n'};
const calls = {
  postGroupCalendarGet: '/v1/group/calendar/get',
  postGroupCalendarEventGet: '/v1/group/calendar/event/get',
  postGroupCalendarEventCreate: '/v1/group/calendar/event/create',
  postGroupCalendarEventModify: '/v1/group/calendar/event/modify',
  postGroupCalendarEventDelete: '/v1/group/calendar/event/delete'
} as const;
const names = Object.keys(calls) as (keyof typeof calls)[];

describe('worfCalendar', () => {
  beforeEach(() => client.post.mockReset());

  itSends(
    client,
    names.map((name) => [name, () => api[name]('tok', body), ['post', calls[name], {...body, Bearer: 'tok', 'content-type': 'application/json'}]])
  );

  it.each(names)('%s sends nothing without a token', async (name) => {
    await expect(api[name](' ', body)).rejects.toThrow('Missing access token');
    expect(client.post).not.toHaveBeenCalled();
  });
});
