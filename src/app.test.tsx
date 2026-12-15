import { expect, test } from 'vitest';
import { parseRoute } from './app';

test('hash routes', () => {
  expect(parseRoute('')).toEqual({ name: 'home' });
  expect(parseRoute('#/')).toEqual({ name: 'home' });
  expect(parseRoute('#/lesson/u1l3')).toEqual({ name: 'lesson', id: 'u1l3' });
  expect(parseRoute('#/review')).toEqual({ name: 'review' });
  expect(parseRoute('#/dialogue/2')).toEqual({ name: 'dialogue', unit: 2 });
  expect(parseRoute('#/settings')).toEqual({ name: 'settings' });
  expect(parseRoute('#/check')).toEqual({ name: 'check' });
});

test('anything unknown goes home', () => {
  expect(parseRoute('#/nope')).toEqual({ name: 'home' });
  expect(parseRoute('#/dialogue/x')).toEqual({ name: 'home' });
  expect(parseRoute('#/lesson/')).toEqual({ name: 'home' });
});
