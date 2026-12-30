import { expect, test } from 'vitest';
import { glassCount, glassesOfTea } from './tea';

test('a glass of tea for every day with a lesson in it, in a row or not', () => {
  expect(glassCount({})).toBe(0);
  expect(glassCount({ '2026-10-02': 20, '2026-12-05': 45, '2026-12-14': 19 })).toBe(2);
});

test('glasses are counted in words that read right', () => {
  expect(glassesOfTea(1)).toBe('1 glass of tea');
  expect(glassesOfTea(12)).toBe('12 glasses of tea');
});
