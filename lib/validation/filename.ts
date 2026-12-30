import {MAX_FILENAME_LENGTH, SAFE_FILENAME_PATTERN} from './patterns';

export type FilenameIssue =
  | {kind: 'too_long'; length: number}
  | {kind: 'characters'; characters: string[]}
  | {kind: 'dots'};

/** A run of the checked name; joined, the parts give back exactly what was checked. */
export interface FilenamePart {
  text: string;
  bad: boolean;
}

export interface FilenameCheck {
  issues: FilenameIssue[];
  parts: FilenamePart[];
}

const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'});

/** The backend counts code points of the composed (NFC) name. */
export const filenameLength = (name: string) => Array.from(name.normalize('NFC')).length;

/** An invisible character (e.g. a zero-width space from a pasted text) can only be named by its code. */
const describeCharacter = (character: string) =>
  /^\p{C}+$/u.test(character)
    ? Array.from(character, (char) => `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`).join(' ')
    : character;

/**
 * Finds what the backend would refuse in a file or folder name, and where. An
 * empty name has no faulty part, so that is left to `filenameSchema`.
 */
export function checkFilename(name: string): FilenameCheck {
  const parts: FilenamePart[] = [];
  const characters = new Set<string>();
  let hasDots = false;

  const add = (text: string, bad: boolean) => {
    const last = parts.at(-1);
    if (last?.bad === bad) last.text += text;
    else parts.push({text, bad});
  };

  // The capture group keeps the runs of dots, at the odd indexes.
  name.split(/(\.{2,})/).forEach((run, index) => {
    if (index % 2 === 1) {
      hasDots = true;
      add(run, true);
      return;
    }
    for (const {segment} of graphemes.segment(run)) {
      const bad = !SAFE_FILENAME_PATTERN.test(segment.normalize('NFC'));
      if (bad) characters.add(describeCharacter(segment));
      add(segment, bad);
    }
  });

  const issues: FilenameIssue[] = [];
  const length = filenameLength(name);
  const isTooLong = length > MAX_FILENAME_LENGTH;
  if (isTooLong) issues.push({kind: 'too_long', length});
  if (characters.size > 0) issues.push({kind: 'characters', characters: [...characters]});
  if (hasDots) issues.push({kind: 'dots'});

  return {issues, parts: isTooLong ? [{text: name, bad: true}] : parts};
}
