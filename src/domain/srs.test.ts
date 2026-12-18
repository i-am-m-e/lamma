import { expect, test } from 'vitest';
import { initialDifficulty } from './fsrs';
import { boxFor, dueIds, grade, introduce, isTricky, memoryOf, newerCard, stageOf, type Card } from './srs';

/** A card as release 1 saved it: box and due day only. */
const boxCard = (box: number, due = '2026-12-14', seen = 3, wrong = 0): Card => ({ box, due, seen, wrong });

test('a new phrase she got right starts on FSRS, due in 2 days', () => {
  expect(introduce('2026-12-14')).toEqual({ box: 1, due: '2026-12-16', seen: 1, wrong: 0, s: 2.31, d: 2.12, r: '2026-12-14' });
});

test('a new phrase she got wrong at first starts weaker, due tomorrow', () => {
  expect(introduce('2026-12-14', false)).toEqual({ box: 1, due: '2026-12-15', seen: 1, wrong: 1, s: 0.21, d: 6.41, r: '2026-12-14' });
});

test('an old box card converts: its gap is its stability, and its due day stays', () => {
  const m = memoryOf(boxCard(3, '2026-12-20'));
  expect(m.s).toBe(7);
  expect(m.r).toBe('2026-12-13');
  expect(m.d).toBeCloseTo(initialDifficulty(3), 5);
});

test('an old card she often got wrong converts as harder', () => {
  const m = memoryOf(boxCard(2, '2026-12-20', 4, 2));
  expect(m.d).toBeCloseTo((initialDifficulty(3) + initialDifficulty(1)) / 2, 4);
});

test('a right answer on time spaces the phrase out and keeps its box in step', () => {
  const c = grade(introduce('2026-12-14'), true, '2026-12-16');
  expect(c.s).toBeCloseTo(10.96, 1);
  expect(c).toMatchObject({ box: 3, due: '2026-12-27', seen: 2, wrong: 0, r: '2026-12-16' });
});

test('a wrong answer lowers stability instead of wiping it, and counts the miss', () => {
  const c = grade(boxCard(4, '2026-12-15', 5, 0), false, '2026-12-15');
  expect(c.s).toBeLessThan(14);
  expect(c.s).toBeGreaterThan(0.21);
  expect(c.wrong).toBe(1);
  expect(c.seen).toBe(6);
  expect(c.box).toBe(boxFor(c.s!));
  expect(c.due <= '2026-12-18').toBe(true);
});

test('only the first answer of a day counts', () => {
  const morning = grade(introduce('2026-12-14'), true, '2026-12-16');
  expect(grade(morning, false, '2026-12-16')).toEqual(morning);
  expect(grade(introduce('2026-12-16'), false, '2026-12-16')).toEqual(introduce('2026-12-16'));
});

test('a new phrase she says she already knows starts with a long gap; missed in practice, it starts weak anyway', () => {
  const usual = introduce('2026-12-14');
  const known = introduce('2026-12-14', true, true);
  expect(known.s!).toBeGreaterThan(usual.s! * 2);
  expect(known.due > usual.due).toBe(true);
  expect(introduce('2026-12-14', false, true)).toEqual(introduce('2026-12-14', false));
});

test('Knew it easily: a right answer she rates easy comes back much later; on a miss it means nothing', () => {
  const start = introduce('2026-12-14');
  const good = grade(start, true, '2026-12-16');
  const easy = grade(start, true, '2026-12-16', true);
  expect(easy.s!).toBeGreaterThan(good.s! * 1.3);
  expect(easy.due > good.due).toBe(true);
  expect(grade(start, false, '2026-12-16', true)).toEqual(grade(start, false, '2026-12-16'));
});

test('dueIds lists due phrases, the one most likely forgotten first', () => {
  const cards: Record<string, Card> = {
    strong: { box: 5, due: '2026-12-14', seen: 6, wrong: 0, s: 30, d: 3, r: '2026-11-14' },
    weak: { box: 1, due: '2026-12-11', seen: 2, wrong: 1, s: 1, d: 6, r: '2026-12-10' },
    later: { box: 2, due: '2026-12-20', seen: 2, wrong: 0, s: 4, d: 3, r: '2026-12-16' },
    old: boxCard(2, '2026-12-13'),
  };
  expect(dueIds(cards, '2026-12-14')).toEqual(['weak', 'old', 'strong']);
});

test('boxFor: the largest old gap not past the stability', () => {
  expect([0.2, 2.9, 3, 10.96, 14, 59, 400].map(boxFor)).toEqual([1, 1, 2, 3, 4, 5, 6]);
});

test('stages: not met, Learning, Growing, Strong, Mastered', () => {
  const at = (s: number): Card => ({ box: boxFor(s), due: '2026-12-20', seen: 2, wrong: 0, s, d: 5, r: '2026-12-10' });
  expect(stageOf(undefined)).toBe(0);
  expect([2.9, 3, 20.9, 21, 89, 90].map((s) => stageOf(at(s)))).toEqual([1, 2, 2, 3, 3, 4]);
  expect(stageOf(boxCard(3))).toBe(2);
});

test('tricky: missed 3 or more times and not yet Strong', () => {
  const c = (wrong: number, s: number): Card => ({ box: 1, due: '2026-12-20', seen: 9, wrong, s, d: 7, r: '2026-12-10' });
  expect(isTricky(c(3, 5))).toBe(true);
  expect(isTricky(c(3, 25))).toBe(false);
  expect(isTricky(c(2, 5))).toBe(false);
  expect(isTricky(undefined)).toBe(false);
});

test('newerCard: the later review wins, then the stronger', () => {
  const early: Card = { box: 5, due: '2027-01-10', seen: 6, wrong: 0, s: 30, d: 3, r: '2026-12-10' };
  const late: Card = { box: 2, due: '2026-12-17', seen: 7, wrong: 1, s: 5, d: 6, r: '2026-12-12' };
  expect(newerCard(early, late)).toBe(late);
  expect(newerCard(late, early)).toBe(late);
  const sameDayWeak = { ...late, s: 3 };
  expect(newerCard(sameDayWeak, late)).toBe(late);
  // A box-only card (last review = due − gap = 2026-12-13) is newer than a card last reviewed on the 12th.
  expect(newerCard(late, boxCard(3, '2026-12-20'))).toEqual(boxCard(3, '2026-12-20'));
});

test('newerCard: a phrase only just met on another phone never replaces one she has reviewed', () => {
  const reviewed: Card = { box: 5, due: '2027-01-10', seen: 6, wrong: 0, s: 30, d: 3, r: '2026-12-10' };
  const metAgain = introduce('2026-12-15');
  expect(newerCard(reviewed, metAgain)).toBe(reviewed);
  expect(newerCard(metAgain, reviewed)).toBe(reviewed);
  // Release 1 introduced cards with seen 0.
  expect(newerCard(reviewed, { box: 1, due: '2026-12-16', seen: 0, wrong: 0 })).toBe(reviewed);
});

test('newerCard: a copy an old app saved without the memory fields keeps the memory', () => {
  const full = grade(introduce('2026-12-14'), true, '2026-12-16'); // s 10.96, due 2026-12-27, box 3
  const { s, d, r, ...stripped } = full;
  expect([s, d, r]).toEqual([full.s, full.d, '2026-12-16']);
  expect(newerCard(full, stripped)).toBe(full);
  expect(newerCard(stripped, full)).toBe(full);
  // Once the old app has actually reviewed it, its box or due day differ and the usual rule applies.
  const reviewedThere = { ...stripped, box: 4, due: '2027-01-08', seen: stripped.seen + 1 };
  expect(newerCard(full, reviewedThere)).toBe(reviewedThere);
});
