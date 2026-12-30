import {expect, it} from 'vitest';
import {inboxItemKey} from '../inbox';

it('gives a notification the same key in every answer, and another one a different key', () => {
  const item = {created_at: '2026-01-01T00:00:00Z', notification_type: 'POLL_CLOSED', title: 'A'};
  expect(inboxItemKey({...item})).toBe(inboxItemKey({...item}));
  expect(new Set([item, {...item, title: 'B'}, {...item, notification_type: 'X'}, {...item, created_at: ''}].map(inboxItemKey)).size).toBe(4);
});
