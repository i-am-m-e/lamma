import type { Day } from '../domain/dates';
import type { Flag, Progress } from '../domain/progress';
import { newerCard } from '../domain/srs';

/** Each key from both sides; where both have it, `pick` chooses. */
function both<T>(a: Record<string, T>, b: Record<string, T>, pick: (a: T, b: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...b };
  for (const [k, v] of Object.entries(a)) out[k] = k in b ? pick(v, b[k]) : v;
  return out;
}

const earlier = (a: Day, b: Day) => (a <= b ? a : b);

/**
 * Two copies of the same learner's progress (this phone and the online copy) made into one, losing
 * nothing either learned. This phone's settings stay. If one was reset later than the other, that one
 * wins whole: what came before a reset is gone.
 */
export function mergeProgress(local: Progress, remote: Progress): Progress {
  const [here, there] = [local.resetAt ?? '', remote.resetAt ?? ''];
  if (here > there) return local;
  if (there > here) return { ...remote, settings: local.settings };
  return {
    ...local,
    lessonsDone: both(local.lessonsDone, remote.lessonsDone, earlier),
    dialoguesDone: both(local.dialoguesDone, remote.dialoguesDone, earlier),
    cards: both(local.cards, remote.cards, newerCard),
    xpByDay: both(local.xpByDay, remote.xpByDay, Math.max),
    reviewsByDay: both(local.reviewsByDay, remote.reviewsByDay, Math.max),
    badges: both(local.badges, remote.badges, earlier),
    plates: both(local.plates, remote.plates, earlier),
    fazzouras: both(local.fazzouras, remote.fazzouras, earlier),
    cooked: both(local.cooked, remote.cooked, earlier),
    kitchen: both(local.kitchen, remote.kitchen, (l, r) => ({ day: earlier(l.day, r.day), n: Math.max(l.n, r.n) })),
    said: both(local.said, remote.said, earlier),
    spelling: both(local.spelling, remote.spelling, (l, r) => (r.n > l.n ? r : l)),
    seen: { ...remote.seen, ...local.seen },
    flags: both<Flag>(local.flags, remote.flags, (l, r) => ({ ...r, ...l })),
  };
}

/** Two different learners' copies put together, as when signing in: a reset of one says nothing about the other. */
export function combine(local: Progress, remote: Progress): Progress {
  const { resetAt: _own, ...own } = local;
  return mergeProgress(remote.resetAt ? { ...own, resetAt: remote.resetAt } : own, remote);
}

/** Loading a code on this phone: the code's progress and settings replace this phone's, except the name. */
export function restore(local: Progress, remote: Progress): Progress {
  return { ...remote, settings: { ...remote.settings, name: local.settings.name } };
}

/** The copy that goes online: names stay on the phone. */
export function withoutName(p: Progress): Progress {
  return { ...p, settings: { ...p.settings, name: '' } };
}
