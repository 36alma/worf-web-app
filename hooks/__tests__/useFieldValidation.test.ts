// @vitest-environment jsdom
import {act, cleanup, renderHook} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {z} from 'zod';
import {useFieldValidation} from '../useFieldValidation';

const t = vi.hoisted(() => (key: string) => `[${key}]`);
vi.mock('next-intl', () => ({useTranslations: () => t}));
afterEach(cleanup);

const schemas = {name: z.string().min(2, 'short').regex(/^[a-z]*$/, 'letters').max(3, 'letters'), age: z.number('number')};
const render = () => renderHook(() => useFieldValidation(schemas)).result;

it('shows the translated errors of one field, each once, until it is right', () => {
  const result = render();
  act(() => expect(result.current.validateField('name', '1234')).toBe(false));
  expect(result.current.errors).toEqual({name: ['[letters]']});
  act(() => expect(result.current.validateField('name', 'abc')).toBe(true));
  expect(result.current.errors).toEqual({});
});

it('takes a field without rules as right', () => {
  const result = render();
  act(() => expect(result.current.validateField('other', null)).toBe(true));
  expect(result.current.errors).toEqual({});
});

it('checks the whole form', () => {
  const result = render();
  act(() => expect(result.current.validateAll({name: 'a'})).toBe(false));
  expect(result.current.errors).toEqual({name: ['[short]'], age: ['[number]']});
  act(() => expect(result.current.validateAll({name: 'ab', age: 1})).toBe(true));
  expect(result.current.errors).toEqual({});
});

it('forgets the errors of one field, or all', () => {
  const result = render();
  act(() => void result.current.validateAll({}));
  act(() => result.current.clearError('name'));
  expect(Object.keys(result.current.errors)).toEqual(['age']);
  const before = result.current.errors;
  act(() => result.current.clearError('name'));
  expect(result.current.errors).toBe(before);
  act(() => result.current.resetErrors());
  expect(result.current.errors).toEqual({});
});
