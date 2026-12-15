import { expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { level, lessonXp, totalXp, unitStars } from './game';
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
  expect(level(3500)).toMatchObject({ n: 10, into: 500, span: 0 });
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
