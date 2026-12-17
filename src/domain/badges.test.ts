import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { awardBadges, badgeList, earnedBadges } from './badges';
import { addDays } from './dates';
import { defaultProgress, type Progress } from './progress';
import type { Card } from './srs';

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const strong: Card = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };
const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), ...over });
const days = (n: number, xp = 25) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(TODAY, -i), xp]));

test('the list: streaks, strong counts, one per unit, perfect round, welcome back', () => {
  expect(badgeList(c).map((b) => b.id)).toEqual(['week', 'month', 'strong-50', 'strong-150', 'strong-300', 'unit-1', 'perfect-round', 'welcome-back']);
  for (const b of badgeList(c)) expect(b.title.length).toBeGreaterThan(0);
});

test('a 7-day streak earns First week; 30 days, A month of tea', () => {
  expect(earnedBadges(c, make({ xpByDay: days(6) }), TODAY)).toEqual([]);
  expect(earnedBadges(c, make({ xpByDay: days(7) }), TODAY)).toEqual(['week']);
  expect(earnedBadges(c, make({ xpByDay: days(30) }), TODAY)).toEqual(['week', 'month']);
});

test('every phrase in a unit Strong earns that unit', () => {
  const ids = Object.keys(c.phrases);
  const almost = Object.fromEntries(ids.slice(1).map((id) => [id, strong]));
  expect(earnedBadges(c, make({ cards: almost }), TODAY)).toEqual([]);
  expect(earnedBadges(c, make({ cards: { ...almost, [ids[0]]: strong } }), TODAY)).toEqual(['unit-1']);
});

test('strong counts only count phrases still in the course', () => {
  const cards = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`gone-${i}`, strong]));
  expect(earnedBadges(c, make({ cards }), TODAY)).toEqual([]);
});

test('a perfect round comes from the review screen', () => {
  expect(earnedBadges(c, make(), TODAY, { perfectRound: true })).toEqual(['perfect-round']);
});

test('welcome back: 50 answered today after 3 or more days with no XP', () => {
  const away = { '2026-12-10': 30, [TODAY]: 40 };
  expect(earnedBadges(c, make({ xpByDay: away, reviewsByDay: { [TODAY]: 50 } }), TODAY)).toEqual(['welcome-back']);
  expect(earnedBadges(c, make({ xpByDay: away, reviewsByDay: { [TODAY]: 49 } }), TODAY)).toEqual([]);
  const twoDays = { '2026-12-11': 30, [TODAY]: 40 };
  expect(earnedBadges(c, make({ xpByDay: twoDays, reviewsByDay: { [TODAY]: 60 } }), TODAY)).toEqual([]);
  // A first ever day isn't coming back.
  expect(earnedBadges(c, make({ xpByDay: { [TODAY]: 40 }, reviewsByDay: { [TODAY]: 60 } }), TODAY)).toEqual([]);
});

test('awarding keeps the first day and never awards twice', () => {
  const p = make({ xpByDay: days(7), badges: { week: '2026-12-01' } });
  const { p: next, fresh } = awardBadges(c, p, TODAY, { perfectRound: true });
  expect(fresh).toEqual(['perfect-round']);
  expect(next.badges).toEqual({ week: '2026-12-01', 'perfect-round': TODAY });
  expect(awardBadges(c, next, TODAY, { perfectRound: true }).fresh).toEqual([]);
});
