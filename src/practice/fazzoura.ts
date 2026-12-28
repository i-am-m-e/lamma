// The daily fazzoura: one Egyptian riddle a day, once she has done something that day.
import type { Content, Fazzoura } from '../content/types';
import type { Day } from '../domain/dates';
import type { Progress } from '../domain/progress';
import { mulberry32, shuffle } from './rng';

/** Today's riddle: the one she opened today, else the next in order. Null before any XP today, or when none are left. */
export function todaysFazzoura(c: Content, p: Progress, today: Day): { fazzoura: Fazzoura; opened: boolean } | null {
  const done = c.fazzouras.find((f) => p.fazzouras[f.id] === today);
  if (done) return { fazzoura: done, opened: true };
  if (!p.xpByDay[today]) return null;
  const next = c.fazzouras.find((f) => !(f.id in p.fazzouras));
  return next ? { fazzoura: next, opened: false } : null;
}

/** The ones she has opened, newest first. */
export function openedFazzouras(c: Content, p: Progress): Fazzoura[] {
  return c.fazzouras
    .filter((f) => f.id in p.fazzouras)
    .reverse()
    .sort((a, b) => p.fazzouras[b.id].localeCompare(p.fazzouras[a.id]));
}

/** The choices in an order that is always the same for one riddle (the first one written is the right one). */
export function shuffledOptions(f: Fazzoura): string[] {
  const seed = [...f.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return shuffle(f.options, mulberry32(seed));
}
