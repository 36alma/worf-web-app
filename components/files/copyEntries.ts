import {copyFile, renameFile} from '@/lib/api/files';
import {copyFolder, renameFolder} from '@/lib/api/folders';
import {filenameLength} from '@/lib/validation/filename';
import {MAX_FILENAME_LENGTH} from '@/lib/validation/patterns';
import {getEntryName, type FsEntry} from './entryTypes';

/** The server takes this many copies in 5 minutes, counted separately for files and for folders. */
export const MAX_COPIES_AT_ONCE = 20;

export function tooManyToCopy(entries: readonly FsEntry[]): boolean {
  const files = entries.filter(({kind}) => kind === 'file').length;
  return Math.max(files, entries.length - files) > MAX_COPIES_AT_ONCE;
}

/** The name itself if it is free, otherwise "name (label).ext", "name (label 2).ext"… */
export function copyName(name: string, kind: FsEntry['kind'], taken: ReadonlySet<string>, label: string): string {
  const dot = kind === 'file' ? name.lastIndexOf('.') : -1;
  const stem = Array.from((dot > 0 ? name.slice(0, dot) : name).normalize('NFC'));
  const extension = dot > 0 ? name.slice(dot) : '';

  let candidate = name;
  for (let number = 1; taken.has(candidate); number += 1) {
    const ending = ` (${number === 1 ? label : `${label} ${number}`})${extension}`;
    candidate = stem.slice(0, Math.max(MAX_FILENAME_LENGTH - filenameLength(ending), 0)).join('').trimEnd() + ending;
  }
  return candidate;
}

/** Names of the messages under `files.copy.errors`. */
export type CopyProblem = 'forbidden' | 'notFound' | 'notAllowedHere' | 'storageFull' | 'groupStorageFull' | 'rateLimited' | 'uncertain' | 'failed';

export function copyProblem(error: unknown, scope: FsEntry['scope']): CopyProblem {
  const response = (error as {response?: {status: number; data?: unknown}} | undefined)?.response;
  if (response?.status === 403) return 'forbidden';
  if (response?.status === 404) return 'notFound';
  if (response?.status === 409) return 'notAllowedHere';
  if (response?.status === 413) return scope === 'group' ? 'groupStorageFull' : 'storageFull';
  if (response?.status === 429) return 'rateLimited';
  // Without an answer from the API itself (a lost connection, a gateway that gave up) the copy may still get done.
  const isApiAnswer = typeof (response?.data as {detail?: unknown} | undefined)?.detail === 'string';
  if (!response || (response.status >= 500 && !isApiAnswer)) return 'uncertain';
  return 'failed';
}

export interface CopyResult {
  copied: number;
  /** How many of the copies had to keep the name of the original, although it was taken. */
  notRenamed: number;
  /** What went wrong, each problem once. */
  problems: CopyProblem[];
}

export interface CopyOptions {
  /** `null` is the root, not the folder on screen. */
  targetFolderId: string | null;
  /** The names in the target folder. The server would allow a second one of them. */
  takenNames: Iterable<string>;
  /** Goes after the name of a copy whose own name is taken. */
  label: string;
  onProgress?: (done: number) => void;
}

/**
 * Copies the entries one after the other. Never tries one again: each request makes another copy. Stops when the rest
 * would be refused as well, or when it is not known what became of the last one.
 */
export async function copyEntries(entries: readonly FsEntry[], {targetFolderId, takenNames, label, onProgress}: CopyOptions): Promise<CopyResult> {
  const taken = new Set(takenNames);
  const problems = new Set<CopyProblem>();
  let copied = 0;
  let notRenamed = 0;

  for (const [index, entry] of entries.entries()) {
    try {
      const copyId =
        entry.kind === 'file'
          ? (await copyFile(entry.id, targetFolderId)).data.file_id
          : (await copyFolder(entry.id, targetFolderId)).data.folder_id;
      copied += 1;

      const name = copyName(getEntryName(entry), entry.kind, taken, label);
      taken.add(name);
      if (name !== getEntryName(entry)) {
        await (entry.kind === 'file' ? renameFile(copyId, name) : renameFolder(copyId, name)).catch(() => {
          notRenamed += 1;
        });
      }
    } catch (error) {
      const problem = copyProblem(error, entry.scope);
      problems.add(problem);
      if (problem === 'rateLimited' || problem === 'uncertain') break;
    }
    onProgress?.(index + 1);
  }

  return {copied, notRenamed, problems: [...problems]};
}

const FILES_CHANGED = 'worf:files-changed';

/** Tells the file list on screen to reload. By the end of a long copy it may not be the one that started it. */
export const announceFilesChanged = () => window.dispatchEvent(new Event(FILES_CHANGED));

export function onFilesChanged(listener: () => void): () => void {
  window.addEventListener(FILES_CHANGED, listener);
  return () => window.removeEventListener(FILES_CHANGED, listener);
}
