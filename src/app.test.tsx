import { expect, test } from 'vitest';
import { parseRoute } from './app';

test('hash routes', () => {
  expect(parseRoute('')).toEqual({ name: 'home' });
  expect(parseRoute('#/')).toEqual({ name: 'home' });
  expect(parseRoute('#/lesson/u1l3')).toEqual({ name: 'lesson', id: 'u1l3' });
  expect(parseRoute('#/review')).toEqual({ name: 'review' });
  expect(parseRoute('#/review/all')).toEqual({ name: 'review', all: true });
  expect(parseRoute('#/dialogue/2')).toEqual({ name: 'dialogue', unit: 2 });
  expect(parseRoute('#/settings')).toEqual({ name: 'settings' });
  expect(parseRoute('#/check')).toEqual({ name: 'check' });
  expect(parseRoute('#/phrases/2')).toEqual({ name: 'phrases', unit: 2 });
  expect(parseRoute('#/sufra')).toEqual({ name: 'sufra' });
  expect(parseRoute('#/said')).toEqual({ name: 'said' });
  expect(parseRoute('#/said/u1-ezzayek')).toEqual({ name: 'said', id: 'u1-ezzayek' });
  expect(parseRoute('#/lessons')).toEqual({ name: 'lessons' });
  expect(parseRoute('#/start')).toEqual({ name: 'start' });
  expect(parseRoute('#/spelling')).toEqual({ name: 'spelling' });
  expect(parseRoute('#/spelling/messages')).toEqual({ name: 'spelling', kind: 'messages' });
  expect(parseRoute('#/spelling/nope')).toEqual({ name: 'spelling' });
  expect(parseRoute('#/grammar')).toEqual({ name: 'grammar' });
  expect(parseRoute('#/fazzoura')).toEqual({ name: 'fazzoura' });
  expect(parseRoute('#/kitchen')).toEqual({ name: 'kitchen' });
  expect(parseRoute('#/kitchen/tea')).toEqual({ name: 'kitchen', dish: 'tea' });
  expect(parseRoute('#/fazzoura/today')).toEqual({ name: 'fazzoura', today: true });
  expect(parseRoute('#/grammar/el')).toEqual({ name: 'grammar', topic: 'el' });
  expect(parseRoute('#/start/check')).toEqual({ name: 'start', check: true });
  expect(parseRoute('#/sufra/dish-ful')).toEqual({ name: 'sufra', arriving: 'dish-ful' });
  expect(parseRoute('#/account/new')).toEqual({ name: 'account', screen: 'new' });
  expect(parseRoute('#/account/signin')).toEqual({ name: 'account', screen: 'signin' });
  expect(parseRoute('#/account/forgot')).toEqual({ name: 'account', screen: 'forgot' });
  expect(parseRoute('#/account/delete')).toEqual({ name: 'account', screen: 'delete' });
});

test('anything unknown goes home', () => {
  expect(parseRoute('#/nope')).toEqual({ name: 'home' });
  expect(parseRoute('#/dialogue/x')).toEqual({ name: 'home' });
  expect(parseRoute('#/phrases/0')).toEqual({ name: 'home' });
  expect(parseRoute('#/lesson/')).toEqual({ name: 'home' });
  expect(parseRoute('#/account/elsewhere')).toEqual({ name: 'home' });
  expect(parseRoute('#/account')).toEqual({ name: 'home' });
});
