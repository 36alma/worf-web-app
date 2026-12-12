import {describe, expect, it} from 'vitest';
import {pollTargets} from '../usePendingPolls';
import type {InboxItem} from '@/lib/types/notifications';

const item = (over: Partial<InboxItem>): InboxItem => ({
  notification_id: 'n',
  notification_type: 'POLL_ACTIVATED',
  category: 'POLL',
  title: '',
  body: '',
  group_id: 'g1',
  group_name: 'Csapat',
  entity: {type: 'poll', id: 'p1'},
  actor: null,
  created_at: '2026-01-01T00:00:00Z',
  read: false,
  archived: false,
  action: null,
  ...over
});

describe('pollTargets', () => {
  it('keeps one target per poll', () => {
    const targets = pollTargets([item({}), item({notification_id: 'n2'}), item({entity: {type: 'poll', id: 'p2'}})]);
    expect(targets.map((t) => t.pollId)).toEqual(['p1', 'p2']);
  });

  it('skips non-poll entities and items without a group', () => {
    const targets = pollTargets([item({entity: {type: 'task', id: 't1'}}), item({group_id: null}), item({entity: null})]);
    expect(targets).toEqual([]);
  });
});
