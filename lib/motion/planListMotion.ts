export interface Point {
  x: number;
  y: number;
}

export interface IdChanges {
  /** Not listed before. */
  entered: string[];
  /** The entered ones that are really new, not just pulled up from the next page because others were removed. */
  added: string[];
  /** Not listed any more. */
  left: string[];
  /** The left ones that are really gone, not just pushed to the next page because others were added. */
  removed: string[];
}

export interface ListMotionPlan extends IdChanges {
  /** `appear`: the list was empty. `replace`: nothing in it is the same. `update`: some items came, went or moved. */
  kind: 'none' | 'appear' | 'replace' | 'update';
  /** How far each remaining item is from where it was. */
  moved: {id: string; dx: number; dy: number}[];
}

/** How many ids stand below the last one that the other list has too. */
function countBelowShared(ids: readonly string[], other: ReadonlySet<string>): number {
  let count = 0;
  while (count < ids.length && !other.has(ids[ids.length - 1 - count])) count++;
  return count;
}

/** Tells what happened to a list from its ids. It may show the first pages only, so both ends of a change can be hidden. */
export function diffIds(before: readonly string[], after: readonly string[]): IdChanges {
  const was = new Set(before);
  const is = new Set(after);
  const entered = after.filter((id) => !was.has(id));
  const left = before.filter((id) => !is.has(id));

  const pulledUp = Math.min(countBelowShared(after, was), left.length);
  const added = entered.slice(0, entered.length - pulledUp);
  // A list that has grown had room for all, so nothing was pushed off its end.
  const pushedOff = after.length > before.length ? 0 : Math.min(countBelowShared(before, is), added.length);
  return {entered, added, left, removed: left.slice(0, left.length - pushedOff)};
}

/** Compares where a list's items were with where they are now. */
export function planListMotion(before: ReadonlyMap<string, Point>, after: ReadonlyMap<string, Point>): ListMotionPlan {
  const changes = diffIds([...before.keys()], [...after.keys()]);
  const moved: ListMotionPlan['moved'] = [];
  for (const [id, now] of after) {
    const was = before.get(id);
    if (!was) continue;
    const dx = was.x - now.x;
    const dy = was.y - now.y;
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) moved.push({id, dx, dy});
  }

  let kind: ListMotionPlan['kind'] = 'update';
  if (changes.entered.length + changes.left.length + moved.length === 0) kind = 'none';
  else if (before.size === 0) kind = 'appear';
  else if (after.size > 0 && changes.entered.length === after.size) kind = 'replace';
  return {kind, ...changes, moved};
}
