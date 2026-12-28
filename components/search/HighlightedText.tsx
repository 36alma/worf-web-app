import type {HighlightRange} from '@/lib/api/search';
import {splitByRanges} from '@/lib/search/highlight';

/** `text` with the found parts marked. It is always written out as text: it may contain anything, `<` too. */
export default function HighlightedText({text, ranges}: {text: string; ranges: readonly HighlightRange[]}) {
  return (
    <>
      {splitByRanges(text, ranges).map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="rounded-[3px] bg-accent-muted text-[color:var(--badge-accent-text)]">
            {part.text}
          </mark>
        ) : (
          part.text
        )
      )}
    </>
  );
}
