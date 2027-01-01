import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { content as real } from '../content';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { badgeList } from './badges';
import { addDays } from './dates';
import {
  awardPlates,
  badgePrize,
  DISHES,
  tablePlaces,
  dishFor,
  finishedUnits,
  glassLevel,
  momentsOf,
  GLASS_LINE,
  PLATE_LINE,
  platesOf,
  prizeBadge,
  POSTCARDS,
  strongLessons,
  sugarCubeCount,
  summaryPrizes,
} from './prizes';
import { defaultProgress, type Progress } from './progress';
import type { Card } from './srs';

const c = buildContent(castYaml, [miniYaml]);
const TODAY = '2026-12-14';
const strong: Card = { box: 5, due: '2027-01-30', seen: 5, wrong: 0, s: 40, d: 3, r: '2026-12-10' };
const weak: Card = { box: 1, due: '2026-12-15', seen: 2, wrong: 1, s: 2, d: 6, r: '2026-12-13' };
const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), ...over });
const allDone = { lessonsDone: { u1l1: TODAY, u1l2: TODAY }, dialoguesDone: { 'u1-dlg': TODAY } };

test('the sufra: koshari, ful, ta\'meya, molokhia, feteer, basbousa for Units 1 to 6, then one for each later unit, each with a line and a picture', () => {
  expect(DISHES.map((d) => d.id)).toEqual([
    'dish-koshari',
    'dish-ful',
    'dish-taameya',
    'dish-molokhia',
    'dish-feteer',
    'dish-basbousa',
    'dish-mahshi',
    'dish-hawawshi',
    'dish-fatta',
    'dish-om-ali',
    'dish-konafa',
    'dish-macarona',
    'dish-roz-bel-laban',
    'dish-kofta',
    'dish-shorbet-ads',
    'dish-mesaqaa',
    'dish-bissara',
    'dish-bamya',
    'dish-shorbet-freek',
    'dish-roz-bel-khalta',
  ]);
  expect(dishFor(2)?.name).toBe('Ful');
  expect(dishFor(21)).toBeUndefined();
  // Every unit that's written has a dish waiting for it.
  for (const u of real.units) expect(dishFor(u.n), `unit ${u.n}`).toBeTruthy();
  for (const d of DISHES) {
    expect(d.kind).toBe('dish');
    expect(d.line.ar && d.line.tr && d.line.en && d.ar && d.about, d.id).toBeTruthy();
    expect(existsSync(join(__dirname, `../../public/art/${d.id}.webp`)), d.id).toBe(true);
  }
});

test("each dish, drink and the full glass has its Masri line", () => {
  expect(DISHES.map((d) => d.line.tr)).toEqual([
    'ahlan beeki 3ala es-sofra!',
    'ful bez-zeit wel-lamoon!',
    'etnein ta3meyya sokhneen, law sama7t!',
    'molokheyyet Tata mafeesh zayyaha!',
    'feteer bel-3asal lel-wlad!',
    '7elwa zayyek!',
    'ma7shi yom el-gom3a, inshallah!',
    '3agabni awi!',
    'kol sana w enti tayyeba!',
    'Tata betsallem 3aleeki!',
    'gebt ma3aya konafa!',
    'ana elli 3amaltaha!',
    'rozz be-laban bel-2erfa!',
    'kofta w te7eena w 3eish sokhn!',
    'shorbet 3ads fel-bard!',
    'el-mesa22a3a a7la tani yom!',
    'besara w basal w 3eish baladi!',
    'el-bamya di to7fa!',
    'shorbet freek tedaffi el-2alb!',
    'rozz bel-khalta fi kol fara7!',
  ]);
  const drinks = ['month', 'strong-50', 'strong-150', 'strong-300', 'perfect-round', 'welcome-back'];
  expect(drinks.map((id) => badgePrize(id)?.line.tr)).toEqual([
    '2ahwa mazboot?',
    'karkadeh sa2e3 yerodd er-roo7!',
    '3aseer 2asab sa2e3!',
    'sa7lab sokhn fel-bard!',
    'lamoon ben-ne3na3!',
    'wa7ashteena! manga?',
  ]);
  expect(GLASS_LINE).toEqual({ ar: 'الشاي جاهز!', tr: 'esh-shai gahez!', en: "The tea's ready!" });
});

test('each postcard has its own line from Tata about that city', () => {
  const cards = ['learned-50', 'week', 'unit-strong', 'chat-2'];
  expect(cards.map((id) => [badgePrize(id)?.name, badgePrize(id)?.line.tr])).toEqual([
    ['Cairo', 'masr omm ed-donya!'],
    ['Alexandria', 'el-ba7r 7elw awi en-naharda!'],
    ['Luxor', 'el-ma3abed to7fa! nefsi teshufeeha.'],
    ['Aswan', 'en-neel hena yegannen! ta3aali.'],
  ]);
  expect(cards.map((id) => badgePrize(id)?.from)).toEqual(['ba7ebbek, Tata', 'bosat, Dina', 'salamaat, Karim', 'ba7ebbek, Khalto Samia']);
});

test('the table has ten places until more than ten units are live', () => {
  expect([1, 9, 10, 11, 12].map(tablePlaces)).toEqual([10, 10, 10, 11, 12]);
});

test('a unit is finished when every lesson and its chat are done', () => {
  expect(finishedUnits(c, make())).toEqual([]);
  expect(finishedUnits(c, make({ lessonsDone: allDone.lessonsDone }))).toEqual([]);
  expect(finishedUnits(c, make({ ...allDone, lessonsDone: { u1l1: TODAY } }))).toEqual([]);
  expect(finishedUnits(c, make(allDone))).toEqual([1]);
});

test('four postcards: Cairo, Alexandria, Luxor, Aswan, each for its own achievement', () => {
  expect(POSTCARDS.map((p) => p.id)).toEqual(['postcard-cairo', 'postcard-alexandria', 'postcard-luxor', 'postcard-aswan']);
  expect(badgePrize('learned-50')?.id).toBe('postcard-cairo');
  expect(badgePrize('week')?.id).toBe('postcard-alexandria');
  expect(badgePrize('unit-strong')?.id).toBe('postcard-luxor');
  expect(badgePrize('chat-2')?.id).toBe('postcard-aswan');
  expect(badgePrize('week')?.line).toEqual({ ar: 'البحر حلو أوي النهارده!', tr: 'el-ba7r 7elw awi en-naharda!', en: 'The sea is so lovely today!' });
});

test('the other achievements bring drinks; a unit at Strong brings nothing of its own', () => {
  const drinks = ['month', 'strong-50', 'strong-150', 'strong-300', 'perfect-round', 'welcome-back'];
  for (const id of drinks) expect(badgePrize(id)?.kind, id).toBe('drink');
  for (const b of badgeList(real)) if (!/^unit-\d+$/.test(b.id)) expect(badgePrize(b.id), b.id).toBeDefined();
  expect(badgePrize('unit-1')).toBeUndefined();
  expect(badgePrize('nonsense')).toBeUndefined();
});

test('the glass fills toward 40 XP and stops at full', () => {
  expect([0, 10, 20, 40, 55, -3].map(glassLevel)).toEqual([0, 0.25, 0.5, 1, 1, 0]);
});

test('sugar cubes: one for every day the glass was full, never taken away by a missed day', () => {
  const xp = { [TODAY]: 40, [addDays(TODAY, -1)]: 39, [addDays(TODAY, -2)]: 60, [addDays(TODAY, -40)]: 45 };
  expect(sugarCubeCount(xp)).toBe(3);
  expect(sugarCubeCount({})).toBe(0);
});

test('a breakfast plate for each lesson whose every phrase is Strong', () => {
  const ids = c.units[0].lessons[0].phraseIds;
  const all = Object.fromEntries(ids.map((id) => [id, strong]));
  expect(strongLessons(c, make({ cards: all }))).toEqual(['u1l1']);
  expect(strongLessons(c, make({ cards: { ...all, [ids[0]]: weak } }))).toEqual([]);
  expect(strongLessons(c, make())).toEqual([]);
  expect(PLATE_LINE).toEqual({ ar: 'فطار ملوك', tr: 'fetar molook', en: 'A breakfast for kings' });
});

test('a breakfast plate is saved with its day and kept when a phrase in its lesson lapses', () => {
  const ids = c.units[0].lessons[0].phraseIds;
  const all = Object.fromEntries(ids.map((id) => [id, strong]));
  const won = awardPlates(c, make({ cards: all }), TODAY);
  expect(won.plates).toEqual({ u1l1: TODAY });
  expect(awardPlates(c, won, '2026-12-20').plates).toEqual({ u1l1: TODAY });
  const lapsed = { ...won, cards: { ...all, [ids[0]]: weak } };
  expect(strongLessons(c, lapsed)).toEqual([]);
  expect(platesOf(c, lapsed)).toEqual(['u1l1']);
  expect(platesOf(c, make({ cards: all }))).toEqual(['u1l1']);
});

test('a lesson strong again after a lapse does not bring its plate round a second time', () => {
  const ids = c.units[0].lessons[0].phraseIds;
  const all = Object.fromEntries(ids.map((id) => [id, strong]));
  const before = make({ cards: { ...all, [ids[0]]: weak }, plates: { u1l1: '2026-12-01' } });
  expect(summaryPrizes(c, before, { ...before, cards: all }, TODAY, []).plates).toEqual([]);
});

test('summary prizes: the pour, the glass filling now, the cubes, the dish, the new postcards, drinks and plates', () => {
  const ids = c.units[0].lessons[0].phraseIds;
  const before = make({ lessonsDone: { u1l1: TODAY, u1l2: TODAY }, xpByDay: { [TODAY]: 30, [addDays(TODAY, -1)]: 45 } });
  const after = make({
    ...allDone,
    xpByDay: { [TODAY]: 50, [addDays(TODAY, -1)]: 45 },
    cards: Object.fromEntries(ids.map((id) => [id, strong])),
  });
  expect(summaryPrizes(c, before, after, TODAY, ['week', 'month', 'unit-1'])).toEqual({
    from: 30,
    to: 50,
    full: true,
    cubes: 2,
    unit: 1,
    dish: dishFor(1),
    postcards: [badgePrize('week')],
    drinks: [badgePrize('month')],
    plates: ['u1l1'],
  });
  const quiet = summaryPrizes(c, after, { ...after, xpByDay: { ...after.xpByDay, [TODAY]: 60 } }, TODAY, []);
  expect(quiet).toMatchObject({ from: 50, to: 60, full: false, cubes: 2, postcards: [], drinks: [], plates: [] });
  expect(quiet.dish).toBeUndefined();
});

test('a golden cube is marked on the finish that brings it, and only that one', () => {
  const days = (n: number, today: number) => make({ xpByDay: { ...Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(TODAY, -1 - i), 45])), [TODAY]: today } });
  expect(summaryPrizes(c, days(3, 30), days(3, 50), TODAY, []).golden).toBe(true);
  expect(summaryPrizes(c, days(3, 50), days(3, 70), TODAY, []).golden).toBeUndefined();
  expect(summaryPrizes(c, days(4, 30), days(4, 50), TODAY, []).golden).toBeUndefined();
});

test('the moments after a finish: the full glass, postcards, drinks, and the dish last', () => {
  const p = { from: 30, to: 45, full: true, cubes: 3, unit: 2, dish: dishFor(2), postcards: [badgePrize('week')!], drinks: [badgePrize('month')!], plates: [] };
  expect(momentsOf(p).map((m) => m.kind)).toEqual(['full', 'postcard', 'drink', 'dish']);
  expect(momentsOf({ ...p, full: false, dish: undefined, unit: undefined, postcards: [], drinks: [] })).toEqual([]);
  expect(momentsOf(undefined)).toEqual([]);
  expect(prizeBadge('postcard-alexandria')).toBe('week');
  expect(prizeBadge('drink-ahwa')).toBe('month');
});
