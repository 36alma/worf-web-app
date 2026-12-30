// @vitest-environment jsdom
import {cleanup, renderHook} from '@testing-library/react';
import {afterEach, expect, it} from 'vitest';
import {taskKey, type Task} from '../types';
import {useTimelineData} from '../useTimelineData';

afterEach(cleanup);

const items = (task: Partial<Task>, canRead = true) =>
  renderHook(() => useTimelineData([{id: 't', summary: 'S', status: 'TODO', ...task} as Task], canRead)).result.current.items;
const span = (task: Partial<Task>) => items(task).map(({start, end}) => [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)])[0];

it.each([
  ['both dates', {started_at: '2026-01-01', due_at: '2026-01-05'}, ['2026-01-01', '2026-01-05']],
  ['the creation in place of the start', {created_at: '2026-01-02', due_at: '2026-01-05'}, ['2026-01-02', '2026-01-05']],
  ['the day before the deadline', {due_at: '2026-01-05'}, ['2026-01-04', '2026-01-05']],
  ['one day without a deadline', {started_at: '2026-01-01'}, ['2026-01-01', '2026-01-02']],
  ['one day when the deadline is before the start', {started_at: '2026-01-03', due_at: '2026-01-01'}, ['2026-01-03', '2026-01-04']]
])('a task spans %s', (_name, task, expected) => {
  expect(span(task)).toEqual(expected);
});

it('leaves out a task without any date, and all of them without permission', () => {
  expect(items({started_at: 'nonsense'})).toEqual([]);
  expect(items({started_at: '2026-01-01'}, false)).toEqual([]);
});

it.each([['TODO', 0], ['IN_PROGRESS', 50], ['IN_REVIEW', 80], ['DONE', 100]] as const)('%s is %i%% done', (status, progress) => {
  expect(items({started_at: '2026-01-01', status})[0]).toMatchObject({progress, name: 'S', hasDueAt: false});
});

it('taskKey stays the same when the server encrypts the id afresh', () => {
  const task = {issue_key: 'W-1', created_at: '2026-01-01'};
  expect(taskKey({...task, id: 'a'} as Task)).toBe(taskKey({...task, id: 'b'} as Task));
  expect(taskKey(task)).not.toBe(taskKey({...task, created_at: '2026-01-02'}));
});
