import { afterEach, expect, test, vi } from 'vitest';
import { onProgressSaved, resetProgressCache, updateProgress } from './state';

afterEach(() => {
  localStorage.clear();
  resetProgressCache();
});

test('listeners hear about every saved change until they stop listening', () => {
  const heard = vi.fn();
  const stop = onProgressSaved(heard);
  updateProgress((p) => ({ ...p, seen: { ...p.seen, 'hint:listen': true } }));
  expect(heard).toHaveBeenCalledTimes(1);
  expect(heard.mock.calls[0][0].seen).toEqual({ 'hint:listen': true });
  stop();
  updateProgress((p) => p);
  expect(heard).toHaveBeenCalledTimes(1);
});
