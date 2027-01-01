import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { content as real } from '../content';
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

test('the list: glasses of tea, phrases learned, strong counts, a unit at Strong, one per unit, perfect round, welcome back', () => {
  expect(badgeList(c).map((b) => b.id)).toEqual([
    'week',
    'month',
    'learned-50',
    'strong-50',
    'strong-150',
    'strong-300',
    'unit-strong',
    'unit-1',
    'perfect-round',
    'welcome-back',
  ]);
  for (const b of badgeList(c)) expect(b.title.length).toBeGreaterThan(0);
});

test('7 glasses of tea earn A week of tea and 30 A month of tea, with or without days between', () => {
  const apart = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(TODAY, -5 * i), 20]));
  expect(earnedBadges(c, make({ xpByDay: apart(6) }), TODAY)).toEqual([]);
  expect(earnedBadges(c, make({ xpByDay: apart(7) }), TODAY)).toEqual(['week']);
  expect(earnedBadges(c, make({ xpByDay: days(6) }), TODAY)).toEqual([]);
  expect(earnedBadges(c, make({ xpByDay: days(7) }), TODAY)).toEqual(['week']);
  expect(earnedBadges(c, make({ xpByDay: days(30) }), TODAY)).toEqual(['week', 'month']);
});

test('every phrase in a unit Strong earns that unit', () => {
  const ids = Object.keys(c.phrases);
  const almost = Object.fromEntries(ids.slice(1).map((id) => [id, strong]));
  expect(earnedBadges(c, make({ cards: almost }), TODAY)).toEqual([]);
  expect(earnedBadges(c, make({ cards: { ...almost, [ids[0]]: strong } }), TODAY)).toEqual(['unit-strong', 'unit-1']);
});

test('50 phrases learned (met in a lesson, so with a review card) earns learned-50', () => {
  const ids = Object.keys(real.phrases).slice(0, 50);
  const weak: Card = { box: 1, due: TODAY, seen: 1, wrong: 0 };
  expect(earnedBadges(real, make({ cards: Object.fromEntries(ids.slice(1).map((id) => [id, weak])) }), TODAY)).toEqual([]);
  expect(earnedBadges(real, make({ cards: Object.fromEntries(ids.map((id) => [id, weak])) }), TODAY)).toEqual(['learned-50']);
});

test("Unit 2's chat done earns chat-2, listed only when there is a Unit 2 chat", () => {
  expect(badgeList(real).map((b) => b.id)).toContain('chat-2');
  expect(badgeList(c).map((b) => b.id)).not.toContain('chat-2');
  expect(earnedBadges(real, make({ dialoguesDone: { 'u2-dlg': TODAY } }), TODAY)).toEqual(['chat-2']);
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
