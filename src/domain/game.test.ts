import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { ALL_CLEAR_XP, LEVELS, level, lessonXp, reviewRoundXp, totalXp, unitStars } from './game';
import { defaultProgress } from './progress';

test('lessonXp: perfect lesson with a 12-run earns 20 + 5 + 4', () => {
  expect(lessonXp({ mistakes: 0, bestRun: 12 })).toEqual({ total: 29, base: 20, perfect: 5, runs: 4 });
});

test('lessonXp: mistakes lose the perfect bonus; runs under 5 earn nothing', () => {
  expect(lessonXp({ mistakes: 2, bestRun: 4 })).toEqual({ total: 20, base: 20, perfect: 0, runs: 0 });
  expect(lessonXp({ mistakes: 1, bestRun: 5 })).toEqual({ total: 22, base: 20, perfect: 0, runs: 2 });
});

test('level thresholds', () => {
  expect(level(0)).toMatchObject({ n: 1, title: 'Guest', into: 0, span: 60 });
  expect(level(59)).toMatchObject({ n: 1, into: 59, span: 60 });
  expect(level(60)).toMatchObject({ n: 2, into: 0, span: 90 });
  expect(level(3500)).toMatchObject({ n: 10, into: 500, span: 700 });
});

test('totalXp sums every day', () => {
  const p = defaultProgress();
  p.xpByDay = { '2026-12-13': 25, '2026-12-14': 40 };
  expect(totalXp(p)).toBe(65);
});

test('unitStars: 0 → lessons 1 → dialogue 2 → every phrase box ≥ 3 → 3', () => {
  const unit = buildContent(castYaml, [miniYaml]).units[0];
  const p = defaultProgress();
  expect(unitStars(unit, p)).toBe(0);

  p.lessonsDone = { u1l1: '2026-12-14' };
  expect(unitStars(unit, p)).toBe(0);

  p.lessonsDone.u1l2 = '2026-12-14';
  expect(unitStars(unit, p)).toBe(1);

  p.dialoguesDone = { 'u1-dlg': '2026-12-14' };
  expect(unitStars(unit, p)).toBe(2);

  const ids = ['u1-ezzayek', 'u1-ezzayak', 'u1-ezzayoko', 'u1-hamdulillah', 'u1-nawwarti', 'u1-da-nourek'];
  for (const id of ids) p.cards[id] = { box: 3, due: '2026-12-20', seen: 4, wrong: 0 };
  expect(unitStars(unit, p)).toBe(3);

  p.cards['u1-ezzayak'].box = 2;
  expect(unitStars(unit, p)).toBe(2);
});

test('reviewRoundXp: 1 XP per 2 questions, +2 per 5 in a row', () => {
  expect(reviewRoundXp(20, 7)).toEqual({ total: 12, base: 10, perfect: 0, runs: 2 });
  expect(reviewRoundXp(5, 3)).toEqual({ total: 3, base: 3, perfect: 0, runs: 0 });
  expect(reviewRoundXp(20, 20)).toEqual({ total: 18, base: 10, perfect: 0, runs: 8 });
  expect(ALL_CLEAR_XP).toBe(10);
});

test('levels run on to 10,000 XP; the first ten are as they were, so no level drops', () => {
  expect(LEVELS).toHaveLength(17);
  expect(LEVELS.slice(0, 10).map((l) => l.xp)).toEqual([0, 60, 150, 300, 500, 800, 1200, 1700, 2300, 3000]);
  expect(LEVELS[16].xp).toBe(10_000);
  for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].xp).toBeGreaterThan(LEVELS[i - 1].xp);
  expect(level(3000).span).toBe(700);
  expect(level(12_000)).toMatchObject({ n: 17, span: 0 });
});
