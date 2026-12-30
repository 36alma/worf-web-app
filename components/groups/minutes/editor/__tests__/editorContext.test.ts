// @vitest-environment jsdom
import {cleanup, renderHook} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {useEditorContext} from '../editorContext';

vi.mock('next-intl', () => ({useLocale: () => 'hu'}));
afterEach(cleanup);

it('names the record being edited, so that it cannot refer to itself', () => {
  const {result, rerender} = renderHook(({id}: {id?: string}) => useEditorContext('g', id), {initialProps: {id: 'm'} as {id?: string}});
  expect(result.current).toEqual({groupId: 'g', locale: 'hu', owner: {type: 'minutes', id: 'm'}});
  const before = result.current;
  rerender({id: 'm'});
  expect(result.current).toBe(before);
  rerender({});
  expect(result.current.owner).toBeUndefined();
});
