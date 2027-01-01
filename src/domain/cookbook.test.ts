import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { plateNow, tataPlates, COOKBOOK, cookedCount, COOK_STEPS, markCooked, newStep } from './cookbook';
import { DISHES } from './prizes';
import { defaultProgress } from './progress';

test('the cookbook has every sufra dish and more, each with a picture, a line and a recipe', () => {
  expect(COOKBOOK.length).toBe(22);
  expect(new Set(COOKBOOK.map((d) => d.id)).size).toBe(COOKBOOK.length);
  for (const d of DISHES) expect(COOKBOOK.map((x) => `dish-${x.id}`)).toContain(d.id);
  for (const d of COOKBOOK) {
    expect(existsSync(`public/art/${d.prize.id}.webp`), d.id).toBe(true);
    expect(d.prize.about && d.prize.line.ar && d.prize.line.tr && d.prize.line.en, d.id).toBeTruthy();
    expect(d.recipe.url, d.id).toMatch(/^https:\/\/(www\.themediterraneandish|amiraspantry)\.com\/\S+\/$/);
    expect(d.recipe.name, d.id).toBeTruthy();
  }
  expect(COOKBOOK.map((d) => d.id)).not.toContain('feseekh'); // made at home it can cause botulism
});

test('cooking a dish keeps its first day, and only real dishes count', () => {
  const once = markCooked(defaultProgress(), 'koshari', '2026-12-27');
  expect(once.cooked).toEqual({ koshari: '2026-12-27' });
  expect(markCooked(once, 'koshari', '2026-12-30')).toBe(once);
  expect(markCooked(once, 'pizza', '2026-12-30')).toBe(once);
  expect(cookedCount({ ...once, cooked: { ...once.cooked, gone: '2026-12-01' } })).toBe(1);
});

test('the last achievement is the whole cookbook, and each is new only on the dish that reaches it', () => {
  expect(COOK_STEPS.map((s) => s.n)).toEqual([1, 5, 10, COOKBOOK.length]);
  expect(newStep(0, 1)?.n).toBe(1);
  expect(newStep(1, 2)).toBeUndefined();
  expect(newStep(4, 5)?.n).toBe(5);
  expect(newStep(5, 5)).toBeUndefined();
});

test("Tata's plates come after a few times in the kitchen, whatever she made, and stay", () => {
  const cooked = (tea: number, molokhia = 0) => ({ ...defaultProgress(), kitchen: { ...(tea ? { tea: { day: '2026-12-30', n: tea } } : {}), ...(molokhia ? { molokhia: { day: '2026-12-30', n: molokhia } } : {}) } });
  const names = (tea: number, molokhia?: number) => tataPlates(cooked(tea, molokhia)).map((p) => p.name);
  expect(names(0)).toEqual([]);
  expect(names(3)).toEqual([]);
  expect(names(2, 2)).toEqual(['Gollash']);
  expect(names(8)).toEqual(['Gollash']);
  expect(names(5, 4)).toEqual(['Gollash', 'Kahk']);
  expect(names(60, 60)).toEqual(['Gollash', 'Kahk']);
  expect(plateNow(cooked(2, 1), cooked(3, 1))?.name).toBe('Gollash');
  expect(plateNow(cooked(3, 1), cooked(4, 1))).toBeUndefined();
});

test("Tata's plates are never a unit's dish, so they stay a surprise", () => {
  const plates = tataPlates({ ...defaultProgress(), kitchen: { tea: { day: '2026-12-30', n: 99 } } });
  expect(plates).toHaveLength(2);
  for (const p of plates) expect(DISHES.map((d) => d.id)).not.toContain(p.id);
});
