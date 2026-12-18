import { expect, test } from 'vitest';
import type { Content } from '../content/types';
import { defaultProgress, type Progress } from '../domain/progress';
import type { Card } from '../domain/srs';
import { countReviews, DAILY_LIMIT, roundsOf, todaysList, waitingCount } from './today';

const TODAY = '2026-12-20';
/** Only `phrases` matters to the list; ids are what it ranks. */
const content = (ids: string[]) => ({ phrases: Object.fromEntries(ids.map((id) => [id, { id }])) }) as unknown as Content;

/** `n` due phrases; a lower number was reviewed longer ago relative to its strength, so it's riskier. */
function pile(n: number): { c: Content; p: Progress } {
  const p = defaultProgress();
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = `p${String(i).padStart(3, '0')}`;
    ids.push(id);
    const card: Card = { box: 2, due: '2026-12-10', seen: 3, wrong: 0, s: 3 + i / 10, d: 5, r: '2026-12-07' };
    p.cards[id] = card;
  }
  return { c: content(ids), p };
}

test('after a long break, today shows at most 100, the ones most likely forgotten first', () => {
  const { c, p } = pile(300);
  const list = todaysList(c, p, TODAY);
  expect(DAILY_LIMIT).toBe(100);
  expect(list).toHaveLength(100);
  expect(list[0]).toBe('p000');
  expect(list[99]).toBe('p099');
  expect(waitingCount(c, p, TODAY)).toBe(300);
});

test('answers already given today come off the ceiling', () => {
  const { c, p } = pile(300);
  expect(todaysList(c, { ...p, reviewsByDay: { [TODAY]: 40 } }, TODAY)).toHaveLength(60);
  expect(todaysList(c, { ...p, reviewsByDay: { [TODAY]: 100 } }, TODAY)).toEqual([]);
  expect(todaysList(c, { ...p, reviewsByDay: { '2026-12-19': 100 } }, TODAY)).toHaveLength(100);
});

test('phrases no longer in the course are left out', () => {
  const { p } = pile(5);
  expect(todaysList(content(['p001', 'p003']), p, TODAY)).toEqual(['p001', 'p003']);
});

test('counting answers adds to today and keeps only the last 7 days', () => {
  const p = { ...defaultProgress(), reviewsByDay: { '2026-12-12': 30, '2026-12-14': 20, [TODAY]: 5 } };
  const next = countReviews(p, TODAY, 20);
  expect(next.reviewsByDay).toEqual({ '2026-12-14': 20, [TODAY]: 25 });
  expect(p.reviewsByDay[TODAY]).toBe(5);
});

test('rounds of 20, the last one shorter', () => {
  const ids = Array.from({ length: 45 }, (_, i) => `x${i}`);
  expect(roundsOf(ids).map((r) => r.length)).toEqual([20, 20, 5]);
  expect(roundsOf([])).toEqual([]);
});
