import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { badgeList } from './badges';
import { addDays } from './dates';
import { badgePrize, DISHES, dishFor, finishedUnits, plateFor, prizeNews, sugarCubes, summaryPrizes } from './prizes';
import { defaultProgress, type Progress } from './progress';
import type { Card } from './srs';

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const strong: Card = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };
const weak: Card = { box: 1, due: '2026-12-15', seen: 2, wrong: 1, s: 2, d: 6, r: '2026-12-13' };
const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), ...over });
const allDone = { lessonsDone: { u1l1: TODAY, u1l2: TODAY }, dialoguesDone: { 'u1-dlg': TODAY } };

test('ten dishes, one per unit, each with a picture and a Masri line', () => {
  expect(DISHES).toHaveLength(10);
  expect(dishFor(1)?.id).toBe('dish-ful');
  expect(dishFor(10)?.id).toBe('dish-konafa');
  expect(dishFor(11)).toBeUndefined();
  for (const d of DISHES) {
    expect(d.kind).toBe('dish');
    expect(d.line.ar && d.line.tr && d.line.en && d.ar).toBeTruthy();
  }
});

test('a unit is finished when every lesson and its chat are done', () => {
  expect(finishedUnits(c, make())).toEqual([]);
  expect(finishedUnits(c, make({ lessonsDone: allDone.lessonsDone }))).toEqual([]);
  expect(finishedUnits(c, make({ ...allDone, lessonsDone: { u1l1: TODAY } }))).toEqual([]);
  expect(finishedUnits(c, make(allDone))).toEqual([1]);
});

test('every achievement has a drink or a postcard, and units get postcards', () => {
  for (const b of badgeList(c)) expect(badgePrize(b.id), b.id).toBeDefined();
  expect(badgePrize('week')?.id).toBe('drink-shai');
  expect(badgePrize('unit-1')).toMatchObject({ id: 'postcard-cairo', kind: 'postcard' });
  expect(badgePrize('unit-3')?.id).toBe('postcard-felucca');
  expect(badgePrize('unit-11')).toBeUndefined();
  expect(badgePrize('nonsense')).toBeUndefined();
});

test('sugar cubes: one for each of the last 7 days that met the goal, today included; a missed day takes none away', () => {
  const xp = { [TODAY]: 25, [addDays(TODAY, -1)]: 30, [addDays(TODAY, -2)]: 5, [addDays(TODAY, -3)]: 20, [addDays(TODAY, -7)]: 40 };
  expect(sugarCubes(xp, TODAY)).toEqual([addDays(TODAY, -3), addDays(TODAY, -1), TODAY]);
  expect(sugarCubes({}, TODAY)).toEqual([]);
});

test('the breakfast plate fills by quarters of the lesson strong, and is full only when all are', () => {
  const ids = c.units[0].lessons[0].phraseIds; // 4 phrases
  const cards = (n: number) => Object.fromEntries(ids.map((id, i) => [id, i < n ? strong : weak]));
  expect([0, 1, 2, 3, 4].map((n) => plateFor(c, make({ cards: cards(n) }), 'u1l1'))).toEqual([0, 1, 2, 3, 4]);
  const two = c.units[0].lessons[1].phraseIds; // 2 phrases
  expect(plateFor(c, make({ cards: { [two[0]]: strong } }), 'u1l2')).toBe(2);
  expect(plateFor(c, make(), 'nope')).toBe(0);
});

test('prize news: the dish when this finish completes a unit, the cube when it first makes the goal today', () => {
  const before = make({ lessonsDone: { u1l1: TODAY, u1l2: TODAY }, xpByDay: { [TODAY]: 10 } });
  const after = make({ ...allDone, xpByDay: { [TODAY]: 25 } });
  expect(prizeNews(c, before, after, TODAY)).toEqual({ dish: dishFor(1), cube: true });
  expect(prizeNews(c, after, { ...after, xpByDay: { [TODAY]: 45 } }, TODAY)).toEqual({ dish: undefined, cube: false });
});

test('summary prizes: the pour starts at the XP before, cubes count after, mint once the first week is won', () => {
  const before = make({ lessonsDone: { u1l1: TODAY, u1l2: TODAY }, xpByDay: { [TODAY]: 10, [addDays(TODAY, -1)]: 30 } });
  const after = make({ ...allDone, xpByDay: { [TODAY]: 25, [addDays(TODAY, -1)]: 30 } });
  expect(summaryPrizes(c, before, after, TODAY, [])).toEqual({ dish: dishFor(1), cube: true, from: 10, cubes: 2, mint: false });
  expect(summaryPrizes(c, before, after, TODAY, ['week']).mint).toBe(true);
  expect(summaryPrizes(c, make({ badges: { week: '2026-12-01' } }), after, TODAY, []).mint).toBe(true);
});
