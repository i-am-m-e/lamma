import { afterEach, expect, test } from 'vitest';
import castYaml from '../content/__fixtures__/cast.yaml?raw';
import miniYaml from '../content/__fixtures__/mini.yaml?raw';
import { buildContent } from '../content/load';
import { clearPlace, loadPlace, PLACES_KEY, savePlace, type LessonPlace } from './place';
import { buildLessonQuestions, lessonSteps } from './questions';
import { mulberry32 } from './rng';
import { Session } from './session';

const c = buildContent(castYaml, [miniYaml]);
const [l1, l2] = c.units[0].lessons;

function place(at = 2): LessonPlace {
  const questions = buildLessonQuestions(l1, c, [], mulberry32(7));
  const session = new Session(questions);
  session.answer(false);
  return {
    v: 1,
    steps: lessonSteps(l1, c, mulberry32(8)),
    questions,
    at,
    practice: { ...session.snapshot(), count: 1, firstWrong: 1 },
  };
}

afterEach(() => localStorage.clear());

test('a saved place comes back for its lesson only', () => {
  const p = place();
  savePlace(localStorage, l1.id, p);
  expect(loadPlace(localStorage, l1.id, c)).toEqual(p);
  expect(loadPlace(localStorage, l2.id, c)).toBeNull();
});

test('each lesson keeps its own place, and clearing one leaves the others', () => {
  savePlace(localStorage, l1.id, place(1));
  savePlace(localStorage, l2.id, { ...place(3), steps: lessonSteps(l2, c, mulberry32(1)), questions: buildLessonQuestions(l2, c, [], mulberry32(2)), practice: undefined });
  clearPlace(localStorage, l1.id);
  expect(loadPlace(localStorage, l1.id, c)).toBeNull();
  expect(loadPlace(localStorage, l2.id, c)?.at).toBe(3);
  clearPlace(localStorage);
  expect(localStorage.getItem(PLACES_KEY)).toBeNull();
});

test('a broken or outdated place is dropped, so the lesson starts fresh', () => {
  const p = place();
  const bad: unknown[] = [
    { ...p, v: 2 },
    { ...p, at: p.steps.length + 1 },
    { ...p, at: -1 },
    { ...p, steps: 'nope' },
    { ...p, questions: [{ kind: 'read', phraseId: 'gone', options: ['a', 'b'], answer: 0 }] },
    { ...p, steps: [{ kind: 'teach', ids: ['gone'] }] },
    { ...p, practice: { ...p.practice!, queue: [{ kind: 'match', phraseIds: ['gone', 'also-gone'] }], retry: [false] } },
  ];
  for (const b of bad) {
    localStorage.setItem(PLACES_KEY, JSON.stringify({ [l1.id]: b }));
    expect(loadPlace(localStorage, l1.id, c)).toBeNull();
  }
  localStorage.setItem(PLACES_KEY, '{not json');
  expect(loadPlace(localStorage, l1.id, c)).toBeNull();
  savePlace(localStorage, l1.id, p); // a bad store is replaced, not a reason to fail
  expect(loadPlace(localStorage, l1.id, c)).toEqual(p);
});

test('no storage, or storage that refuses, never stops the lesson', () => {
  const refusing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('blocked'); } } as unknown as Storage;
  expect(() => savePlace(refusing, l1.id, place())).not.toThrow();
  expect(loadPlace(refusing, l1.id, c)).toBeNull();
  expect(() => clearPlace(refusing, l1.id)).not.toThrow();
  expect(loadPlace(null, l1.id, c)).toBeNull();
  expect(() => savePlace(null, l1.id, place())).not.toThrow();
});
