import {describe, expect, it} from 'vitest';
import {describeForLog, redactToken, safeTextContentType} from '../upstream-text';

describe('redactToken', () => {
  it('takes out every occurrence, and nothing without a token', () => {
    expect(redactToken('a tok b tok', 'tok')).toBe('a [redacted] b [redacted]');
    expect(redactToken('a tok', undefined)).toBe('a tok');
  });
  it('reads the token as text, not as a pattern', () => {
    expect(redactToken('abc a.c', 'a.c')).toBe('abc [redacted]');
  });
});

describe('describeForLog', () => {
  it('drops the echoed input at any depth', () => {
    expect(describeForLog('{"detail":[{"msg":"bad","input":{"password":"p"}}]}')).toBe('{"detail":[{"msg":"bad"}]}');
  });
  it('only gives the length of what is not JSON', () => {
    expect(describeForLog('<b>secret</b>')).toBe('[non-JSON body, 13 characters]');
  });
});

describe('safeTextContentType', () => {
  it.each(['application/json', 'application/json; charset=utf-8', 'TEXT/CSV', 'text/calendar;method=REQUEST'])('keeps %s', (type) => {
    expect(safeTextContentType(type)).toBe(type);
  });
  it.each(['text/html', 'image/svg+xml', 'application/json-x', 'text/plainish', ''])('turns %j into plain text', (type) => {
    expect(safeTextContentType(type)).toBe('text/plain; charset=utf-8');
  });
});
