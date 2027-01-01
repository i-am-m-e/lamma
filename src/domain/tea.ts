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

const EIGHT = 8;

/**
 * Golden sugar cubes among the first `cubes`: one in every eight, never at the same spot twice running.
 * Worked out from the count, so there is nothing to save, no two phones disagree and none can be lost.
 * A quiet surprise: nothing in Lamma says they exist until one has landed, or how often they come.
 */
export function goldenCubes(cubes: number): number {
  let golden = 0;
  for (let i = 0; i * EIGHT < cubes; i++) if (cubes >= i * EIGHT + 1 + ((i * 5 + 3) % EIGHT)) golden++;
  return golden;
}

export const glassesOfTea = (n: number): string => `${n} ${n === 1 ? 'glass' : 'glasses'} of tea`;
