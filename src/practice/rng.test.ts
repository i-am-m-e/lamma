import { expect, test } from 'vitest';
import { mulberry32, shuffle } from './rng';

test('mulberry32 is deterministic and stays in [0, 1)', () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  for (let i = 0; i < 100; i++) {
    const x = a();
    expect(x).toBe(b());
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(1);
  }
});

test('shuffle keeps every item, does not touch the input, and actually reorders', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = shuffle(input, mulberry32(3));
  expect([...out].sort()).toEqual(input);
  expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  const orders = new Set([1, 2, 3, 4, 5].map((s) => shuffle(input, mulberry32(s)).join()));
  expect(orders.size).toBeGreaterThan(1);
});
