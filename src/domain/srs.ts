import { addDays, type Day } from './dates';

/** Days until the next review for boxes 1..6. */
export const INTERVALS = [1, 3, 7, 14, 30, 60] as const;
const TOP_BOX = INTERVALS.length;

export interface Card {
  box: number;
  due: Day;
  seen: number;
  wrong: number;
}

export function introduce(today: Day): Card {
  return { box: 1, due: addDays(today, INTERVALS[0]), seen: 0, wrong: 0 };
}

export function grade(card: Card, correct: boolean, today: Day): Card {
  if (!correct) return { box: 1, due: addDays(today, 1), seen: card.seen + 1, wrong: card.wrong + 1 };
  const box = Math.min(card.box + 1, TOP_BOX);
  return { box, due: addDays(today, INTERVALS[box - 1]), seen: card.seen + 1, wrong: card.wrong };
}

/** Ids of cards due today or earlier: oldest due date first, then lowest box. */
export function dueIds(cards: Record<string, Card>, today: Day): string[] {
  return Object.entries(cards)
    .filter(([, c]) => c.due <= today)
    .sort(([, a], [, b]) => (a.due === b.due ? a.box - b.box : a.due < b.due ? -1 : 1))
    .map(([id]) => id);
}
