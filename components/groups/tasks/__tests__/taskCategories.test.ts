import {describe, expect, it} from 'vitest';
import {parseTaskCategories, toTaskCategory} from '../taskCategories';

describe('task categories', () => {
  it('reads the documented list answer', () => {
    const payload = {task_categories: [{id: 'c1', name: 'Pénzügy', color: '#22c55e', is_global: false}]};
    expect(parseTaskCategories(payload)).toEqual([{task_category_id: 'c1', name: 'Pénzügy', color: '#22c55e'}]);
  });

  it('accepts a wrapped answer and a bare list', () => {
    const expected = [{task_category_id: 'c1', name: 'Pénzügy', color: '#22c55e'}];
    expect(parseTaskCategories({data: {task_categories: expected}})).toEqual(expected);
    expect(parseTaskCategories(expected)).toEqual(expected);
  });

  it('is empty when the answer holds no list', () => {
    expect(parseTaskCategories(null)).toEqual([]);
    expect(parseTaskCategories({message: 'ok'})).toEqual([]);
  });

  it('completes a new category from what was sent, as the answer is only its id', () => {
    expect(toTaskCategory({name: 'Rendezvény', color: '#f97316', task_category_id: 'c2'})).toEqual({
      task_category_id: 'c2',
      name: 'Rendezvény',
      color: '#f97316'
    });
  });
});
