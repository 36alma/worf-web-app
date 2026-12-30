import {beforeEach, describe, expect, it, vi} from 'vitest';
import {ENTITY_ADAPTERS, loadEvents, type PickerItem} from '../entities';

const api = vi.hoisted(() => ({
  getTaskPanel: vi.fn(), deleteTask: vi.fn(), getGroupCalendars: vi.fn(), getGroupCalendarEvents: vi.fn(), deleteGroupCalendarEvent: vi.fn(),
  getGroupPosts: vi.fn(), deleteGroupPost: vi.fn(), listMinutes: vi.fn(), deleteMinutes: vi.fn(), listFiles: vi.fn(), deleteFile: vi.fn()
}));
vi.mock('@/lib/api/tasks', () => api);
vi.mock('@/lib/api/calendar', () => api);
vi.mock('@/lib/api/posts', () => api);
vi.mock('@/lib/api/minutes', () => api);
vi.mock('@/lib/api/files', () => api);

const ctx = {groupId: 'g', locale: 'hu'};
const pages = {current_page: 1, total_pages: 2};
const date = new Date('2026-01-05T08:00:00Z').toLocaleString();

beforeEach(() => {
  Object.values(api).forEach((call) => call.mockReset().mockResolvedValue({data: undefined}));
});

describe('the lists to pick from', () => {
  it('shows tasks by their key and status', async () => {
    api.getTaskPanel.mockResolvedValue({data: {tasks: [
      {id: 1, issue_key: 'W-1', summary: 'S', status: 'IN_PROGRESS'}, {id: 2, issue_key: 'W-2', summary: 'T', status: 'NEW'}, {id: 3}
    ], ...pages}});
    const {items, hasMore} = await ENTITY_ADAPTERS.task.list(ctx, 1);
    expect(items.map(({id, label, subtitle}) => [id, label, subtitle])).toEqual([['1', 'W-1 · S', 'In Progress'], ['2', 'W-2 · T', 'NEW'], ['3', ' · ', undefined]]);
    expect(hasMore).toBe(true);
    expect(api.getTaskPanel).toHaveBeenCalledWith({group_id: 'g', page_number: 1, load_task_number: 50});
  });

  it('shows the events of every calendar', async () => {
    api.getGroupCalendars.mockResolvedValue({data: {group_calendars: [{group_calendar_id: 'c1', calendar_name: 'One'}, {group_calendar_id: 'c2'}]}});
    api.getGroupCalendarEvents.mockImplementation(async ({group_calendar_id: id}: {group_calendar_id: string}) => ({
      data: {group_calendar_events: [{group_calendar_event_id: `e-${id}`, name: 'E', start_at: id === 'c1' ? '2026-01-05T08:00:00Z' : 'x'}]}
    }));
    const events = await loadEvents(ctx);
    expect(events.map(({id, subtitle}) => [id, subtitle])).toEqual([['e-c1', `One · ${date}`], ['e-c2', 'c2']]);
    expect(events[1].raw?.group_calendar_id).toBe('c2');
    await expect(ENTITY_ADAPTERS.event.list(ctx, 1)).resolves.toEqual({items: events, hasMore: false});
  });

  it('shows posts, alone or beside their category', async () => {
    api.getGroupPosts.mockResolvedValue({data: {posts: [{post: {post_id: 'p1', title: 'A'}, category: {name: 'C'}}, {id: 'p2', title: 'B'}]}});
    const {items, hasMore} = await ENTITY_ADAPTERS.post.list(ctx, 1);
    expect(items).toMatchObject([{id: 'p1', label: 'A', subtitle: 'C'}, {id: 'p2', label: 'B', subtitle: undefined}]);
    expect(hasMore).toBe(false);
  });

  it('shows minutes with their date', async () => {
    api.listMinutes.mockResolvedValue({data: {minutes: [{id: 'm', subject: 'S', meeting_date: '2026-01-05T08:00:00Z'}, {minutes_id: 'n'}], ...pages}});
    const {items} = await ENTITY_ADAPTERS.minutes.list(ctx, 2);
    expect(items).toMatchObject([{id: 'm', label: 'S', subtitle: date}, {id: 'n', label: '', subtitle: undefined}]);
  });

  it('pages files by offset, and tells whose they are', async () => {
    api.listFiles.mockResolvedValue({data: {items: [{id: 'f', original_name: 'a.txt', is_owner: true}], total: 52}});
    const {items, hasMore} = await ENTITY_ADAPTERS.file.list(ctx, 2);
    expect(api.listFiles).toHaveBeenCalledWith({scope: 'group', group_id: 'g', offset: 50, limit: 50});
    expect(items).toMatchObject([{id: 'f', label: 'a.txt', isOwner: true}]);
    expect(hasMore).toBe(true);
    expect(ENTITY_ADAPTERS.file.ownerOnly).toBe(true);
  });

  it.each(['task', 'event', 'post', 'minutes'] as const)('has no %s in an empty answer', async (name) => {
    await expect(ENTITY_ADAPTERS[name].list(ctx, 1)).resolves.toEqual({items: [], hasMore: false});
  });
});

it.each([
  ['task', 'deleteTask', [{group_id: 'g', task_id: ['x']}]],
  ['event', 'deleteGroupCalendarEvent', [{group_id: 'g', group_calendar_id: 'c', group_calendar_event_id: 'x'}]],
  ['post', 'deleteGroupPost', ['g', 'x']],
  ['minutes', 'deleteMinutes', [{group_id: 'g', minutes_id: 'x'}]],
  ['file', 'deleteFile', ['x']]
] as const)('deletes the chosen %s', async (name, call, args) => {
  const item: PickerItem = {type: name, id: 'x', label: '', raw: {group_calendar_id: 'c'}};
  await ENTITY_ADAPTERS[name].remove?.(ctx, item);
  expect(api[call].mock.calls).toEqual([args]);
});
