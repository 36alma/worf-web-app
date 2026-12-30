import {describe, expect, it} from 'vitest';
import {formatFileSize, formatMimeType, formatUploadedAt, getFileCategory, sanitizeFilename} from '../formatFiles';

describe('sanitizeFilename', () => {
  it('keeps Hungarian letters, composed', () => {
    expect(sanitizeFilename('árvíztűrő TÜKÖRFÚRÓGÉP.txt'.normalize('NFD'))).toBe('árvíztűrő TÜKÖRFÚRÓGÉP.txt'.normalize('NFC'));
  });

  it('strips other accents to the base ASCII letter', () => {
    expect(sanitizeFilename('piñata à č.txt')).toBe('pinata a c.txt');
  });

  it('replaces disallowed characters with underscore', () => {
    expect(sanitizeFilename('report:final?.pdf')).toBe('report_final_.pdf');
  });

  it('strips path traversal segments', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('._._etc_passwd');
  });

  it('leaves an already-valid name untouched', () => {
    expect(sanitizeFilename('Invoice (2026).pdf')).toBe('Invoice (2026).pdf');
  });
});

describe('formatFileSize', () => {
  it.each([
    [null, '-'],
    [Number.NaN, '-'],
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1.0 KB'],
    [1536, '1.5 KB'],
    [10 * 1024, '10 KB'],
    [5 * 1024 ** 2, '5.0 MB'],
    [3 * 1024 ** 3, '3.0 GB'],
    [5000 * 1024 ** 4, '5000 TB']
  ])('%s → %s', (bytes, label) => {
    expect(formatFileSize(bytes)).toBe(label);
  });
});

describe('formatMimeType', () => {
  it.each([
    [null, '-'],
    ['', '-'],
    ['application/pdf', 'PDF'],
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOCX'],
    ['image/heic', 'HEIC'],
    ['application/x-unknown', 'application/x-unknown']
  ])('%s → %s', (type, label) => {
    expect(formatMimeType(type)).toBe(label);
  });
});

describe('formatUploadedAt', () => {
  it('formats a date, and shows anything else as it came', () => {
    const iso = '2026-01-02T03:04:05Z';
    expect(formatUploadedAt(iso)).toBe(new Date(iso).toLocaleString());
    expect(formatUploadedAt('yesterday')).toBe('yesterday');
  });
});

describe('getFileCategory', () => {
  it.each([
    [null, 'other'],
    ['image/png', 'image'],
    ['text/csv', 'spreadsheet'],
    ['application/pdf', 'document'],
    ['application/zip', 'other']
  ])('%s is %s', (type, category) => {
    expect(getFileCategory(type)).toBe(category);
  });
});
