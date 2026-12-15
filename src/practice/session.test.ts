import { expect, test } from 'vitest';
import type { Q } from './questions';
import { Session } from './session';

const read = (phraseId: string): Q => ({ kind: 'read', phraseId, options: ['a', 'b'], answer: 0 });
const match: Q = { kind: 'match', phraseIds: ['m1', 'm2', 'm3', 'm4'] };

test('run, best run and mistakes: right, right, wrong, right', () => {
  const s = new Session([read('a'), read('b'), read('c'), read('d')]);
  s.answer(true);
  s.answer(true);
  s.answer(false);
  s.answer(true);
  expect(s.run()).toBe(1);
  expect(s.bestRun()).toBe(2);
  expect(s.mistakes()).toBe(1);
});

test('a wrong answer comes back once at the end, then the session ends', () => {
  const q1 = read('a');
  const q2 = read('b');
  const s = new Session([q1, q2]);
  s.answer(false);
  expect(s.current()).toBe(q2);
  s.answer(true);
  expect(s.current()).toEqual(q1);
  s.answer(false);
  expect(s.done()).toBe(true);
  expect(s.current()).toBeNull();
  expect(s.mistakes()).toBe(2);
});

test('firstTry records only the first attempt per phrase', () => {
  const s = new Session([read('a'), read('b')]);
  s.answer(false); // a wrong first
  s.answer(true); // b right
  s.answer(true); // a right on the retry: still counts as missed
  expect(s.firstTry()).toEqual({ a: false, b: true });
});

test('a phrase missed in any question counts as missed', () => {
  const s = new Session([read('a'), read('a')]);
  s.answer(true);
  s.answer(false);
  s.answer(true);
  expect(s.firstTry()).toEqual({ a: false });
});

test('match: only the pairs that were missed count as missed', () => {
  const s = new Session([match]);
  s.answer(false, ['m2']);
  s.answer(true);
  expect(s.firstTry()).toEqual({ m1: true, m2: false, m3: true, m4: true });
});

test('an empty session is done', () => {
  expect(new Session([]).done()).toBe(true);
});

test('remaining counts what is left, retries included; isRetry marks a comeback', () => {
  const s = new Session([read('a'), read('b')]);
  expect(s.remaining()).toBe(2);
  expect(s.isRetry()).toBe(false);
  s.answer(false);
  expect(s.remaining()).toBe(2);
  s.answer(true);
  expect(s.isRetry()).toBe(true);
  s.answer(true);
  expect(s.remaining()).toBe(0);
  expect(s.isRetry()).toBe(false);
});
