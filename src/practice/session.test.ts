import { expect, test } from 'vitest';
import type { Q } from './questions';
import { Session } from './session';

const read = (phraseId: string): Q => ({ kind: 'read', phraseId, options: ['a', 'b'], answer: 0 });
const match: Q = { kind: 'match', phraseIds: ['m1', 'm2', 'm3', 'm4'] };

test('Knew it easily: kept for a phrase right first time, ignored after a miss or on a match, kept in a saved place', () => {
  const a = read('a');
  const b = read('b');
  const s = new Session([a, b, match]);
  s.answer(true);
  s.markEasy(a);
  s.answer(false);
  s.markEasy(b);
  s.answer(true);
  s.markEasy(match);
  expect(s.easy()).toEqual(['a']);
  const back = Session.restore(JSON.parse(JSON.stringify(s.snapshot())));
  expect(back.easy()).toEqual(['a']);
  expect(Session.restore({ ...s.snapshot(), easy: undefined }).easy()).toEqual([]);
});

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

test('a saved session, restored after a JSON round trip, carries on exactly where it was', () => {
  const s = new Session([read('a'), read('b'), match, read('c')]);
  s.answer(true);
  s.answer(false); // b comes back at the end
  s.answer(false, ['m2']); // the match comes back too
  const restored = Session.restore(JSON.parse(JSON.stringify(s.snapshot())));
  expect(restored.current()).toEqual(read('c'));
  expect(restored.remaining()).toBe(3);
  expect(restored.isRetry()).toBe(false);
  expect(restored.run()).toBe(0);
  expect(restored.bestRun()).toBe(1);
  expect(restored.mistakes()).toBe(2);
  expect(restored.firstTry()).toEqual(s.firstTry());
  restored.answer(true); // c
  expect(restored.isRetry()).toBe(true);
  expect(restored.current()).toEqual(read('b'));
  restored.answer(false); // a comeback answered wrong is not asked a third time
  expect(restored.current()).toEqual(match);
  restored.answer(true);
  expect(restored.done()).toBe(true);
  expect(restored.mistakes()).toBe(3);
  expect(restored.firstTry()).toEqual({ a: true, b: false, m1: true, m2: false, m3: true, m4: true, c: true });
});

test('an encore is asked once at the end and never changes the first try', () => {
  const s = new Session([read('a'), read('b')], [read('a')]);
  expect(s.remaining()).toBe(3);
  s.answer(true); // a
  s.answer(true); // b
  expect(s.isRetry()).toBe(true);
  s.answer(false); // a again, wrong: not counted, not asked again
  expect(s.done()).toBe(true);
  expect(s.firstTry()).toEqual({ a: true, b: true });
});

test('swapping questions keeps their order, their comebacks and the grading', () => {
  const s = new Session([read('a'), read('b'), read('c')]);
  s.answer(false); // a comes back at the end
  s.swap((q) => (q.kind === 'read' && q.phraseId !== 'c' ? { ...q, kind: 'listen' } : q));
  expect(s.remaining()).toBe(3);
  expect(s.current()).toMatchObject({ kind: 'listen', phraseId: 'b' });
  expect(s.isRetry()).toBe(false);
  s.answer(true);
  expect(s.current()).toEqual(read('c'));
  s.answer(true);
  expect(s.current()).toMatchObject({ kind: 'listen', phraseId: 'a' });
  expect(s.isRetry()).toBe(true);
  s.answer(true);
  expect(s.done()).toBe(true);
  expect(s.firstTry()).toEqual({ a: false, b: true, c: true });
});
