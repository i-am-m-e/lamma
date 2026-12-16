import type { Day } from '../domain/dates';
import type { Flag, Progress } from '../domain/progress';
import type { Card } from '../domain/srs';

/** Each key from both sides; where both have it, `pick` chooses. */
function both<T>(a: Record<string, T>, b: Record<string, T>, pick: (a: T, b: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...b };
  for (const [k, v] of Object.entries(a)) out[k] = k in b ? pick(v, b[k]) : v;
  return out;
}

const earlier = (a: Day, b: Day) => (a <= b ? a : b);
/** The card further along: higher box, then later due day (the rule `migrate` uses). */
const ahead = (a: Card, b: Card) => (b.box > a.box || (b.box === a.box && b.due > a.due) ? b : a);

/**
 * Two copies of the same learner's progress (this phone and the online copy) made into one, losing
 * nothing either learned. This phone's settings stay.
 */
export function mergeProgress(local: Progress, remote: Progress): Progress {
  return {
    ...local,
    lessonsDone: both(local.lessonsDone, remote.lessonsDone, earlier),
    dialoguesDone: both(local.dialoguesDone, remote.dialoguesDone, earlier),
    cards: both(local.cards, remote.cards, ahead),
    xpByDay: both(local.xpByDay, remote.xpByDay, Math.max),
    seen: { ...remote.seen, ...local.seen },
    flags: both<Flag>(local.flags, remote.flags, (l, r) => ({ ...r, ...l })),
  };
}

/** Loading a code on this phone: the code's progress and settings replace this phone's, except the name. */
export function restore(local: Progress, remote: Progress): Progress {
  return { ...remote, settings: { ...remote.settings, name: local.settings.name } };
}

/** The copy that goes online: names stay on the phone. */
export function withoutName(p: Progress): Progress {
  return { ...p, settings: { ...p.settings, name: '' } };
}
