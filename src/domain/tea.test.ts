import { expect, test } from 'vitest';
import { goldenCubes, glassCount, glassesOfTea } from './tea';

test('a glass of tea for every day with a lesson in it, in a row or not', () => {
  expect(glassCount({})).toBe(0);
  expect(glassCount({ '2026-10-02': 20, '2026-12-05': 45, '2026-12-14': 19 })).toBe(2);
});

test('glasses are counted in words that read right', () => {
  expect(glassesOfTea(1)).toBe('1 glass of tea');
  expect(glassesOfTea(12)).toBe('12 glasses of tea');
});

test('some sugar cubes are golden: the first within four, then one in every eight, and never one fewer', () => {
  const upTo = Array.from({ length: 400 }, (_, n) => goldenCubes(n));
  expect(upTo.slice(0, 5)).toEqual([0, 0, 0, 0, 1]);
  for (let n = 1; n < 400; n++) expect(upTo[n] - upTo[n - 1]).toBeOneOf([0, 1]);
  for (let n = 8; n < 400; n += 8) expect(upTo[n]).toBe(n / 8);
  const gaps = new Set(upTo.flatMap((g, n) => (n && g > upTo[n - 1] ? [n % 8] : [])));
  expect(gaps.size).toBeGreaterThan(4); // not a rhythm she could count
});
