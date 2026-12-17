import { addDays, weekKey, type Day } from './dates';

export const GOAL_XP = 20;
export const LESSON_XP = 20;
/** The tea glass fills at this: today's review and a lesson. Half of it (GOAL_XP) keeps the streak. */
export const GLASS_XP = 40;
export const DIALOGUE_XP = 15;

export interface Streak {
  count: number;
  todayDone: boolean;
  /** Missed days forgiven inside the streak, most recent first. */
  skipDays: Day[];
}

/**
 * Consecutive days the daily goal was met, counting back from yesterday (plus today once done).
 * One missed day per ISO week is forgiven; a forgiven day keeps the streak alive but adds nothing.
 */
export function streak(xpByDay: Record<Day, number>, today: Day): Streak {
  const met = (day: Day) => (xpByDay[day] ?? 0) >= GOAL_XP;
  const todayDone = met(today);
  let count = todayDone ? 1 : 0;
  const skipDays: Day[] = [];
  const pending: Day[] = []; // forgiven days not yet followed (further back) by a done day
  const usedWeeks = new Set<string>();

  for (let day = addDays(today, -1); ; day = addDays(day, -1)) {
    if (met(day)) {
      count++;
      skipDays.push(...pending);
      pending.length = 0;
      continue;
    }
    const week = weekKey(day);
    if (usedWeeks.has(week)) break;
    usedWeeks.add(week);
    pending.push(day);
  }
  return { count, todayDone, skipDays };
}
