import { addDays, daysBetween, type Day } from './dates';
import { initialDifficulty, initialMemory, intervalFor, nextMemory, retrievability } from './fsrs';

/**
 * Release 1's review gaps, in days, for boxes 1..6. Cards still carry a box (the largest gap not past
 * the phrase's stability) so an old copy of the app keeps reviewing sensibly, and an old card's box
 * gives its starting stability.
 */
export const INTERVALS = [1, 3, 7, 14, 30, 60] as const;

/**
 * One phrase's review state. `s` (stability, days), `d` (difficulty, 1–10) and `r` (last review day)
 * are FSRS's; a card without them was saved by release 1 or an old copy and is converted on use.
 */
export interface Card {
  box: number;
  due: Day;
  seen: number;
  wrong: number;
  s?: number;
  d?: number;
  r?: Day;
}

export interface CardMemory {
  s: number;
  d: number;
  r: Day;
}

const round2 = (x: number) => Math.round(x * 100) / 100;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const MIN_STORED_S = 0.01;

const hasMemory = (c: Card): c is Card & CardMemory =>
  typeof c.s === 'number' && c.s > 0 && typeof c.d === 'number' && typeof c.r === 'string';

/** The card's FSRS memory; an old box card's gap is its stability, and its due day stays the same. */
export function memoryOf(card: Card): CardMemory {
  if (hasMemory(card)) return { s: card.s, d: card.d, r: card.r };
  const s = INTERVALS[clamp(card.box, 1, INTERVALS.length) - 1];
  const easy = initialDifficulty(3);
  const missRate = card.wrong / Math.max(card.seen, 1);
  return { s, d: clamp(easy + (initialDifficulty(1) - easy) * missRate, 1, 10), r: addDays(card.due, -s) };
}

/** The largest old gap not past the stability, as a box number. */
export function boxFor(s: number): number {
  let box = 1;
  INTERVALS.forEach((gap, i) => {
    if (gap <= s) box = i + 1;
  });
  return box;
}

function scheduled(s: number, d: number, today: Day): Pick<Card, 'box' | 'due' | 's' | 'd' | 'r'> {
  const stored = Math.max(round2(s), MIN_STORED_S);
  return { box: boxFor(stored), due: addDays(today, intervalFor(stored)), s: stored, d: round2(d), r: today };
}

/**
 * A phrase met in a lesson: her first answer on it is its first rating. `known`: she said she already
 * knows it ("I know this one"), so a right answer starts it as Easy, with a long first gap.
 */
export function introduce(today: Day, correct = true, known = false): Card {
  const m = initialMemory(correct ? (known ? 4 : 3) : 1);
  return { seen: 1, wrong: correct ? 0 : 1, ...scheduled(m.s, m.d, today) };
}

/**
 * Her first answer of the day on a phrase she already has; later answers that day change nothing.
 * `easy`: she said she knew it easily (FSRS Easy instead of Good); it counts only on a right answer.
 */
export function grade(card: Card, correct: boolean, today: Day, easy = false): Card {
  const mem = memoryOf(card);
  if (mem.r >= today) return card;
  const next = nextMemory(mem, daysBetween(mem.r, today), correct ? (easy ? 4 : 3) : 1);
  return { seen: card.seen + 1, wrong: card.wrong + (correct ? 0 : 1), ...scheduled(next.s, next.d, today) };
}

/** 0 not met, 1 Learning (under 3 days), 2 Growing (under 21), 3 Strong (under 90), 4 Mastered. */
export function stageOf(card: Card | undefined): 0 | 1 | 2 | 3 | 4 {
  if (!card) return 0;
  const { s } = memoryOf(card);
  return s < 3 ? 1 : s < 21 ? 2 : s < 90 ? 3 : 4;
}

/** Missed 3 or more times and not yet Strong. */
export function isTricky(card: Card | undefined): boolean {
  return !!card && card.wrong >= 3 && stageOf(card) < 3;
}

/** Her chance of remembering the phrase today. */
export function chanceToday(card: Card, today: Day): number {
  const { s, r } = memoryOf(card);
  return retrievability(daysBetween(r, today), s);
}

/** Ids of cards due today or earlier, the one she's most likely to have forgotten first. */
export function dueIds(cards: Record<string, Card>, today: Day): string[] {
  return Object.entries(cards)
    .filter(([, c]) => c.due <= today)
    .map(([id, c]) => [id, chanceToday(c, today)] as const)
    .sort(([a, ra], [b, rb]) => ra - rb || (a < b ? -1 : a > b ? 1 : 0))
    .map(([id]) => id);
}

/**
 * Of two copies of one card (two phones, or a renamed phrase), the one reviewed more recently; on the
 * same day, the stronger. A card she has only just met (a phone that didn't have it yet met it again)
 * never replaces one she has reviewed, and a copy an old app saved without the memory fields never
 * replaces the card it came from.
 */
export function newerCard(a: Card, b: Card): Card {
  // An old app copy saves cards without s/d/r; otherwise unchanged, that copy is the same card.
  const stripped = (x: Card, y: Card) =>
    !hasMemory(x) && hasMemory(y) && x.box === y.box && x.due === y.due && x.seen === y.seen && x.wrong === y.wrong;
  if (stripped(a, b)) return b;
  if (stripped(b, a)) return a;
  const justMet = (c: Card) => c.seen <= 1;
  if (justMet(a) !== justMet(b)) return justMet(a) ? b : a;
  const ma = memoryOf(a);
  const mb = memoryOf(b);
  if (ma.r !== mb.r) return mb.r > ma.r ? b : a;
  return mb.s > ma.s ? b : a;
}
