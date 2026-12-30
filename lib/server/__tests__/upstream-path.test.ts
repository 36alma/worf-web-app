import {describe, expect, it} from 'vitest';
import {hasDotSegments} from '../upstream-path';

describe('hasDotSegments', () => {
  it.each(['../a', 'a/..', 'a/./b', '%2e%2e/a', '%252e%252e%252fa', 'a\\..\\b', '.\t./a', 'a%zz'])('refuses %j', (path) => {
    expect(hasDotSegments(path)).toBe(true);
  });
  it.each(['group/get', 'a..b/c', '...', 'file.txt', 'a%20b', ''])('lets %j through', (path) => {
    expect(hasDotSegments(path)).toBe(false);
  });
});
