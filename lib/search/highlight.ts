import type {HighlightRange} from '@/lib/api/search';

export interface TextPart {
  text: string;
  isMatch: boolean;
}

/** Cuts `text` up at the borders of `ranges`. Ranges that overlap or reach out of the text do no harm. */
export function splitByRanges(text: string, ranges: readonly HighlightRange[]): TextPart[] {
  const parts: TextPart[] = [];
  let done = 0;
  const cut = (end: number, isMatch: boolean) => {
    if (end > done) parts.push({text: text.slice(done, end), isMatch});
    done = Math.max(done, end);
  };

  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    cut(Math.min(start, text.length), false);
    cut(Math.min(end, text.length), true);
  }
  cut(text.length, false);
  return parts;
}
