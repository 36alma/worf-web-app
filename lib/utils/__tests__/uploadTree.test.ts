import {describe, expect, it} from 'vitest';
import {fromDataTransfer, fromFileList, summarizePending} from '../uploadTree';

const file = (name: string, size = 1, relativePath = '') =>
  Object.defineProperty(new File(['x'.repeat(size)], name), 'webkitRelativePath', {value: relativePath});

const fileEntry = (name: string) => ({
  isFile: true,
  isDirectory: false,
  name,
  file: (resolve: (value: File) => void) => resolve(file(name))
});

/** Like a browser, a directory hands out its entries in batches, until an empty one. */
const directoryEntry = (name: string, ...batches: object[][]) => ({
  isFile: false,
  isDirectory: true,
  name,
  createReader: () => {
    const rest = [...batches];
    return {readEntries: (resolve: (value: object[]) => void) => resolve(rest.shift() ?? [])};
  }
});

const transfer = (entries: (object | null)[], files: File[] = []) =>
  ({
    items: entries.map((entry) => ({kind: 'file', webkitGetAsEntry: () => entry})),
    files
  }) as unknown as DataTransfer;

const paths = (pending: {file: File; dir: string[]}[]) => pending.map(({file: {name}, dir}) => [...dir, name].join('/'));

describe('fromFileList', () => {
  it('keeps the folder of a file that was picked with its folder', () => {
    expect(paths(fromFileList([file('a.txt'), file('b.txt', 1, 'docs/2026/b.txt')]))).toEqual(['a.txt', 'docs/2026/b.txt']);
  });
});

describe('fromDataTransfer', () => {
  it('walks dropped folders, through every batch', async () => {
    const docs = directoryEntry('docs', [fileEntry('1'), directoryEntry('deep', [fileEntry('2')])], [fileEntry('3')]);
    await expect(fromDataTransfer(transfer([docs, fileEntry('4')])).then(paths)).resolves.toEqual([
      'docs/1',
      'docs/deep/2',
      'docs/3',
      '4'
    ]);
  });

  it('takes the plain files when the browser has no entries', async () => {
    await expect(fromDataTransfer(transfer([null], [file('a.txt')])).then(paths)).resolves.toEqual(['a.txt']);
  });

  it('ignores dropped text', async () => {
    const data = {items: [{kind: 'string', webkitGetAsEntry: () => fileEntry('x')}], files: []} as unknown as DataTransfer;
    await expect(fromDataTransfer(data)).resolves.toEqual([]);
  });

  it('fails when a file cannot be read', async () => {
    const broken = {...fileEntry('a'), file: (_: unknown, reject: (reason: Error) => void) => reject(new Error('gone'))};
    await expect(fromDataTransfer(transfer([broken]))).rejects.toThrow('gone');
  });
});

describe('summarizePending', () => {
  it('counts every folder on the way once', () => {
    const pending = [
      {file: file('1', 10), dir: ['a', 'b']},
      {file: file('2', 5), dir: ['a', 'b']},
      {file: file('3', 1), dir: ['b']},
      {file: file('4', 0), dir: []}
    ];
    expect(summarizePending(pending)).toEqual({fileCount: 4, folderCount: 3, totalBytes: 16});
    expect(summarizePending([])).toEqual({fileCount: 0, folderCount: 0, totalBytes: 0});
  });
});
