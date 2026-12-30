import type { Day } from './dates';

/** A day with this much is a glass of tea: one lesson. */
export const GOAL_XP = 20;
export const LESSON_XP = 20;
/** Today's glass is full at this, and gets its sugar and mint: today's review and a lesson. */
export const GLASS_XP = 40;
export const DIALOGUE_XP = 15;

/**
 * Glasses of tea so far: every day she reached GOAL_XP, in a row or not. Days only gain XP, so the
 * count only ever goes up, and a missed day costs nothing.
 */
export const glassCount = (xpByDay: Record<Day, number>): number => Object.values(xpByDay).filter((xp) => xp >= GOAL_XP).length;

export const glassesOfTea = (n: number): string => `${n} ${n === 1 ? 'glass' : 'glasses'} of tea`;
