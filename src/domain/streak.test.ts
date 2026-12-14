import { expect, test } from 'vitest';
import { streak } from './streak';

test('counts consecutive goal days including today', () => {
  const xp = { '2026-12-11': 20, '2026-12-12': 25, '2026-12-13': 20, '2026-12-14': 20 };
  expect(streak(xp, '2026-12-14')).toEqual({ count: 4, todayDone: true, skipDays: [] });
});

test('today not done yet does not break the streak', () => {
  const xp = { '2026-12-12': 20, '2026-12-13': 20, '2026-12-14': 5 };
  expect(streak(xp, '2026-12-14')).toEqual({ count: 2, todayDone: false, skipDays: [] });
});

test('one missed day in a week is forgiven as a skip day', () => {
  // Thu 10 Dec missed; Tue 8 Dec missed too, but that week already used its skip day.
  const xp = { '2026-12-09': 20, '2026-12-11': 20, '2026-12-12': 20, '2026-12-13': 20 };
  expect(streak(xp, '2026-12-14')).toEqual({ count: 4, todayDone: false, skipDays: ['2026-12-10'] });
});

test('a second missed day in the same week ends the streak', () => {
  const xp = { '2026-12-09': 20, '2026-12-11': 20, '2026-12-13': 20 };
  expect(streak(xp, '2026-12-14')).toEqual({ count: 2, todayDone: false, skipDays: ['2026-12-12'] });
});

test('skip days reset each ISO week', () => {
  // Sun 13 Dec is missed in week 50 and Sun 6 Dec in week 49: one skip day each, both forgiven.
  const xp = { '2026-12-04': 20, '2026-12-05': 20, '2026-12-07': 20, '2026-12-08': 20, '2026-12-09': 20, '2026-12-10': 20, '2026-12-11': 20, '2026-12-12': 20 };
  expect(streak(xp, '2026-12-14')).toEqual({ count: 8, todayDone: false, skipDays: ['2026-12-13', '2026-12-06'] });
});

test('nothing done means no streak and no skip days', () => {
  expect(streak({}, '2026-12-14')).toEqual({ count: 0, todayDone: false, skipDays: [] });
});
