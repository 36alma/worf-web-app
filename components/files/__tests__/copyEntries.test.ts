import {beforeEach, describe, expect, it, vi} from 'vitest';
import {filenameLength} from '@/lib/validation/filename';
import {filenameSchema} from '@/lib/validation/schemas';
import type {FsEntry} from '../entryTypes';

const api = vi.hoisted(() => ({copyFile: vi.fn(), renameFile: vi.fn(), copyFolder: vi.fn(), renameFolder: vi.fn()}));
vi.mock('@/lib/api/files', () => ({copyFile: api.copyFile, renameFile: api.renameFile}));
vi.mock('@/lib/api/folders', () => ({copyFolder: api.copyFolder, renameFolder: api.renameFolder}));

import {announceFilesChanged, copyEntries, copyName, copyProblem, onFilesChanged, tooManyToCopy} from '../copyEntries';

const base = {scope: 'private', is_owner: true, can_share: true, is_starred: false} as const;
const file = (original_name: string): FsEntry => ({
  ...base,
  kind: 'file',
  id: `id of ${original_name}`,
  original_name,
  mime_type: null,
  size_bytes: 1,
  uploaded_at: '2026-01-01T00:00:00Z',
  folder_id: null
});
const folder = (name: string): FsEntry => ({...base, kind: 'folder', id: `id of ${name}`, name, created_at: '2026-01-01T00:00:00Z'});
const refusal = (status: number, data: unknown = {detail: 'Refused.'}) => ({response: {status, data}});

const copy = (entries: FsEntry[], takenNames: string[] = [], onProgress?: (done: number) => void) =>
  copyEntries(entries, {targetFolderId: 'target', takenNames, label: 'másolat', onProgress});

beforeEach(() => {
  vi.resetAllMocks();
  api.copyFile.mockResolvedValue({data: {file_id: 'new file'}});
  api.copyFolder.mockResolvedValue({data: {folder_id: 'new folder'}});
  api.renameFile.mockResolvedValue({});
  api.renameFolder.mockResolvedValue({});
});

describe('copyName', () => {
  const name = (original: string, kind: 'file' | 'folder', ...taken: string[]) => copyName(original, kind, new Set(taken), 'másolat');

  it('keeps a name that is free', () => {
    expect(name('riport.pdf', 'file', 'más.pdf')).toBe('riport.pdf');
  });

  it('goes before the extension of a file, and after all of a folder name', () => {
    expect(name('riport.v2.pdf', 'file', 'riport.v2.pdf')).toBe('riport.v2 (másolat).pdf');
    expect(name('riport.v2', 'folder', 'riport.v2')).toBe('riport.v2 (másolat)');
    expect(name('.env', 'file', '.env')).toBe('.env (másolat)');
  });

  it('counts on until it finds a free name', () => {
    expect(name('a.txt', 'file', 'a.txt', 'a (másolat).txt', 'a (másolat 2).txt')).toBe('a (másolat 3).txt');
  });

  it('shortens a long name to what the server accepts', () => {
    const long = `${'á'.repeat(251)}.pdf`;
    const result = name(long, 'file', long);
    expect(filenameLength(result)).toBe(255);
    expect(result.endsWith('á (másolat).pdf')).toBe(true);
    expect(filenameSchema.safeParse(result).success).toBe(true);
  });
});

describe('tooManyToCopy', () => {
  it('counts files and folders separately', () => {
    const files = Array.from({length: 20}, (_, index) => file(`${index}`));
    const folders = Array.from({length: 20}, (_, index) => folder(`${index}`));
    expect(tooManyToCopy([...files, ...folders])).toBe(false);
    expect(tooManyToCopy([...files, file('one more')])).toBe(true);
    expect(tooManyToCopy([...folders, folder('one more')])).toBe(true);
  });
});

describe('copyProblem', () => {
  it.each([
    [refusal(403), 'forbidden'],
    [refusal(404), 'notFound'],
    [refusal(409), 'notAllowedHere'],
    [refusal(413), 'storageFull'],
    [refusal(429), 'rateLimited'],
    [refusal(422, {detail: [{loc: []}]}), 'failed'],
    [refusal(500, {detail: 'Folder copy failed.'}), 'failed'],
    [refusal(500, 'Internal Server Error'), 'uncertain'],
    [refusal(504, '<html>'), 'uncertain'],
    [new Error('Network Error'), 'uncertain']
  ])('%o is %s', (error, problem) => {
    expect(copyProblem(error, 'private')).toBe(problem);
  });

  it('blames the storage of the group for an entry of a group', () => {
    expect(copyProblem(refusal(413), 'group')).toBe('groupStorageFull');
  });
});

describe('copyEntries', () => {
  it('copies files and folders to the target, and renames nothing without need', async () => {
    expect(await copy([file('a.txt'), folder('D')])).toEqual({copied: 2, notRenamed: 0, problems: []});
    expect(api.copyFile).toHaveBeenCalledExactlyOnceWith('id of a.txt', 'target');
    expect(api.copyFolder).toHaveBeenCalledExactlyOnceWith('id of D', 'target');
    expect(api.renameFile).not.toHaveBeenCalled();
    expect(api.renameFolder).not.toHaveBeenCalled();
  });

  it('renames the copy, not the original, when the name is taken', async () => {
    await copy([file('a.txt'), folder('D')], ['a.txt', 'D']);
    expect(api.renameFile).toHaveBeenCalledExactlyOnceWith('new file', 'a (másolat).txt');
    expect(api.renameFolder).toHaveBeenCalledExactlyOnceWith('new folder', 'D (másolat)');
  });

  it('also avoids the names of the copies it has just made', async () => {
    await copy([file('a.txt'), file('a.txt')]);
    expect(api.renameFile).toHaveBeenCalledExactlyOnceWith('new file', 'a (másolat).txt');
  });

  it('counts a copy that could not be renamed as made', async () => {
    api.renameFile.mockRejectedValue(refusal(429));
    expect(await copy([file('a.txt')], ['a.txt'])).toEqual({copied: 1, notRenamed: 1, problems: []});
  });

  it('sends one request at a time and reports how far it is', async () => {
    let running = 0;
    api.copyFile.mockImplementation(async () => {
      expect(running++).toBe(0);
      await Promise.resolve();
      running--;
      return {data: {file_id: 'new file'}};
    });
    const onProgress = vi.fn();
    await copy([file('a'), file('b'), file('c')], [], onProgress);
    expect(onProgress.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('goes on after a refusal that concerns one entry, and names each problem once', async () => {
    api.copyFile.mockRejectedValueOnce(refusal(404)).mockRejectedValueOnce(refusal(404));
    expect(await copy([file('a'), file('b'), file('c')])).toEqual({copied: 1, notRenamed: 0, problems: ['notFound']});
  });

  it.each([
    ['rateLimited', refusal(429)],
    ['uncertain', new Error('Network Error')]
  ])('stops when it is %s, and never tries again', async (problem, error) => {
    api.copyFile.mockRejectedValue(error);
    expect(await copy([file('a'), file('b')])).toEqual({copied: 0, notRenamed: 0, problems: [problem]});
    expect(api.copyFile).toHaveBeenCalledTimes(1);
  });
});

describe('onFilesChanged', () => {
  it('hears of changes until it is stopped', () => {
    vi.stubGlobal('window', new EventTarget());
    const listener = vi.fn();
    const stop = onFilesChanged(listener);
    announceFilesChanged();
    stop();
    announceFilesChanged();
    expect(listener).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
