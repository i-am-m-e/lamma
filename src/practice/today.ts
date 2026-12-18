import type { Content } from '../content/types';
import { addDays, type Day } from '../domain/dates';
import type { Progress } from '../domain/progress';
import { chanceToday } from '../domain/srs';
import { dueIn } from './questions';

/** Review answers a day at most; the rest waits and is re-ranked tomorrow. */
export const DAILY_LIMIT = 100;
export const ROUND_SIZE = 20;
/** More waiting than this, and Home suggests reviewing before the next lesson. */
export const NUDGE_AT = 60;
const KEEP_DAYS = 7;

/** Every phrase due today or earlier. */
export function waitingCount(c: Content, p: Progress, today: Day): number {
  return dueIn(c, p.cards, today).length;
}

/** Today's review: the phrases she's most likely to have forgotten first, up to what's left of today's 100. */
export function todaysList(c: Content, p: Progress, today: Day): string[] {
  const left = Math.max(0, DAILY_LIMIT - (p.reviewsByDay[today] ?? 0));
  return dueIn(c, p.cards, today).slice(0, left);
}

/** Review everything: every phrase she has learned, the one she's most likely to have forgotten first. */
export function everyLearned(c: Content, p: Progress, today: Day): string[] {
  return Object.entries(p.cards)
    .filter(([id]) => id in c.phrases)
    .map(([id, card]) => [id, chanceToday(card, today)] as const)
    .sort(([a, ra], [b, rb]) => ra - rb || (a < b ? -1 : a > b ? 1 : 0))
    .map(([id]) => id);
}

/** `n` more Review answers today; days older than a week are dropped. */
export function countReviews(p: Progress, today: Day, n: number): Progress {
  const oldest = addDays(today, -(KEEP_DAYS - 1));
  const kept = Object.fromEntries(Object.entries(p.reviewsByDay).filter(([day]) => day >= oldest));
  return { ...p, reviewsByDay: { ...kept, [today]: (kept[today] ?? 0) + n } };
}

export function roundsOf(ids: string[]): string[][] {
  const rounds: string[][] = [];
  for (let i = 0; i < ids.length; i += ROUND_SIZE) rounds.push(ids.slice(i, i + ROUND_SIZE));
  return rounds;
}
