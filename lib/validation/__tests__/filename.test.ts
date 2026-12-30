import {describe, expect, it} from 'vitest';
import {checkFilename} from '../filename';
import {filenameSchema} from '../schemas';

/** The checked name with every faulty part in brackets, to show at a glance what gets marked. */
const marked = (value: string) =>
  checkFilename(value)
    .parts.map(({text, bad}) => (bad ? `[${text}]` : text))
    .join('');

describe('checkFilename', () => {
  it.each(['árvíztűrő tükörfúrógép', 'ÁRVÍZTŰRŐ TÜKÖRFÚRÓGÉP', 'Invoice_2026-01 (final).pdf', ''])('finds nothing wrong with %j', (name) => {
    expect(checkFilename(name).issues).toEqual([]);
    expect(marked(name)).toBe(name);
  });

  it('accepts accented letters in decomposed form, as macOS sends them', () => {
    const name = 'tükörfúró'.normalize('NFD');
    expect(checkFilename(name).issues).toEqual([]);
    expect(marked(name)).toBe(name);
  });

  it('marks exactly the characters that are not allowed, and names each once', () => {
    expect(marked('a#b?!c#')).toBe('a[#]b[?!]c[#]');
    expect(checkFilename('a#b?!c#').issues).toEqual([{kind: 'characters', characters: ['#', '?', '!']}]);
  });

  it('marks path separators', () => {
    expect(marked('a/b\\c')).toBe('a[/]b[\\]c');
  });

  it('keeps characters made of several code points whole', () => {
    expect(checkFilename('a👨‍👩‍👧b').issues).toEqual([{kind: 'characters', characters: ['👨‍👩‍👧']}]);
    expect(marked('a👨‍👩‍👧b')).toBe('a[👨‍👩‍👧]b');
  });

  it('names an invisible character by its code', () => {
    expect(checkFilename('a\u200bb').issues).toEqual([{kind: 'characters', characters: ['U+200B']}]);
  });

  it('marks consecutive dots, but not single ones', () => {
    expect(marked('a.b...c')).toBe('a.b[...]c');
    expect(checkFilename('a.b...c').issues).toEqual([{kind: 'dots'}]);
  });

  it('marks the whole name once it is too long', () => {
    expect(checkFilename('ő'.repeat(255)).issues).toEqual([]);
    expect(checkFilename('ő'.repeat(255).normalize('NFD')).issues).toEqual([]);
    const name = 'ő'.repeat(256);
    expect(checkFilename(name)).toEqual({issues: [{kind: 'too_long', length: 256}], parts: [{text: name, bad: true}]});
  });

  it('reports every problem at once', () => {
    expect(checkFilename('..#').issues.map(({kind}) => kind)).toEqual(['characters', 'dots']);
  });

  it.each(['ékezet', 'a#', 'a..b', 'a/b', 'x'.repeat(256), 'ñ'])('agrees with the schema on %j', (name) => {
    expect(checkFilename(name).issues.length === 0).toBe(filenameSchema.safeParse(name).success);
  });
});

describe('filenameSchema', () => {
  const firstError = (name: string) => filenameSchema.safeParse(name).error?.issues[0]?.message;

  it('returns the name in composed form', () => {
    expect(filenameSchema.parse('fúró'.normalize('NFD'))).toBe('fúró'.normalize('NFC'));
  });
  it('has a message for an empty, a too long and a dotted name', () => {
    expect(firstError('')).toBe('required');
    expect(firstError('   ')).toBe('required');
    expect(firstError('x'.repeat(256))).toBe('too_long');
    expect(firstError('a..b')).toBe('filename_path');
  });
});
