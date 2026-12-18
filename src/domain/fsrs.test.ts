import { describe, expect, test } from 'vitest';
import { initialDifficulty, initialMemory, intervalFor, nextMemory, retrievability, W } from './fsrs';

// Expected values come from a Python port of the published FSRS-6 formulas (py-fsrs scheduler,
// awesome-fsrs wiki) with the default parameters.

test('the 21 FSRS-6 default parameters', () => {
  expect(W).toHaveLength(21);
  expect(W[0]).toBe(0.212);
  expect(W[20]).toBe(0.1542);
});

test('retrievability is 90% when the elapsed days equal the stability', () => {
  expect(retrievability(5, 5)).toBeCloseTo(0.9, 6);
  expect(retrievability(10, 5)).toBeCloseTo(0.845885, 5);
  expect(retrievability(0, 5)).toBe(1);
});

test('first answers set the starting memory', () => {
  expect(initialMemory(1)).toEqual({ s: 0.212, d: 6.4133 });
  const good = initialMemory(3);
  expect(good.s).toBe(2.3065);
  expect(good.d).toBeCloseTo(2.118104, 5);
  expect(initialDifficulty(1)).toBeCloseTo(6.4133, 5);
});

test('intervals are whole days from 1 to 365', () => {
  expect(intervalFor(2.3065)).toBe(2);
  expect(intervalFor(10.964332)).toBe(11);
  expect(intervalFor(1000)).toBe(365);
  expect(intervalFor(0.01)).toBe(1);
});

describe('a phrase reviewed on time, then forgotten, then relearned', () => {
  const steps: [number, 1 | 3, number, number, number][] = [
    // elapsed days, rating, stability, difficulty, next interval
    [2, 3, 10.964332, 2.111214, 11],
    [11, 3, 46.280217, 2.104331, 46],
    [46, 1, 2.93258, 7.389976, 3],
    [1, 3, 4.959883, 7.377814, 5],
    [5, 3, 12.415327, 7.365665, 12],
  ];
  let m = initialMemory(3);
  for (const [elapsed, g, s, d, next] of steps) {
    test(`rating ${g} after ${elapsed} days`, () => {
      m = nextMemory(m, elapsed, g);
      expect(m.s).toBeCloseTo(s, 4);
      expect(m.d).toBeCloseTo(d, 4);
      expect(intervalFor(m.s)).toBe(next);
    });
  }
});

test('a late review she still gets right counts for more', () => {
  const onTime = nextMemory(initialMemory(3), 2, 3);
  const late = nextMemory(initialMemory(3), 4, 3);
  expect(late.s).toBeCloseTo(16.177263, 4);
  expect(late.s).toBeGreaterThan(onTime.s);
});

test('a miss never raises stability', () => {
  const m = { s: 30, d: 5 };
  for (const elapsed of [1, 10, 30, 90]) expect(nextMemory(m, elapsed, 1).s).toBeLessThanOrEqual(30);
});
