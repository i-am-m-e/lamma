import { describe, expect, test } from 'vitest';
import { defaultProgress, type Progress } from '../domain/progress';
import type { Card } from '../domain/srs';
import { mergeProgress, restore, withoutName } from './merge';

const make = (over: Partial<Progress> = {}): Progress => ({ ...defaultProgress(), ...over });
const card = (box: number, due: string): Card => ({ box, due, seen: box, wrong: 0 });

describe('mergeProgress: two copies of the same learner', () => {
  test('lessons and chats done from both, keeping the earlier day', () => {
    const local = make({ lessonsDone: { u1l1: '2026-12-10' }, dialoguesDone: { 'u1-dlg': '2026-12-12' } });
    const remote = make({ lessonsDone: { u1l1: '2026-12-08', u1l2: '2026-12-11' }, dialoguesDone: {} });
    const m = mergeProgress(local, remote);
    expect(m.lessonsDone).toEqual({ u1l1: '2026-12-08', u1l2: '2026-12-11' });
    expect(m.dialoguesDone).toEqual({ 'u1-dlg': '2026-12-12' });
  });

  test('the copy reviewed most recently wins, whichever side it is on', () => {
    const early: Card = { box: 5, due: '2027-01-10', seen: 6, wrong: 0, s: 30, d: 3, r: '2026-12-10' };
    const late: Card = { box: 2, due: '2026-12-17', seen: 7, wrong: 1, s: 5, d: 6, r: '2026-12-12' };
    expect(mergeProgress(make({ cards: { x: early } }), make({ cards: { x: late } })).cards.x).toEqual(late);
    expect(mergeProgress(make({ cards: { x: late } }), make({ cards: { x: early } })).cards.x).toEqual(late);
    // An old app copy's box card counts as reviewed on its due day minus its gap.
    const boxOnly = card(3, '2026-12-20'); // last review 2026-12-13
    expect(mergeProgress(make({ cards: { x: late } }), make({ cards: { x: boxOnly } })).cards.x).toEqual(boxOnly);
    const both = mergeProgress(make({ cards: { a: early } }), make({ cards: { b: late } }));
    expect(Object.keys(both.cards).sort()).toEqual(['a', 'b']);
  });

  test('breakfast plates from both copies are kept, each with its earlier day', () => {
    const m = mergeProgress(make({ plates: { u1l1: '2026-12-14' } }), make({ plates: { u1l1: '2026-12-10', u1l2: '2026-12-12' } }));
    expect(m.plates).toEqual({ u1l1: '2026-12-10', u1l2: '2026-12-12' });
  });

  test("what was made in Tata's kitchen on either copy is kept: the earlier day, the higher count", () => {
    const m = mergeProgress(
      make({ kitchen: { tea: { day: '2026-12-31', n: 3 } } }),
      make({ kitchen: { tea: { day: '2026-12-30', n: 1 }, molokhia: { day: '2027-01-02', n: 1 } } }),
    );
    expect(m.kitchen).toEqual({ tea: { day: '2026-12-30', n: 3 }, molokhia: { day: '2027-01-02', n: 1 } });
  });

  test('phrases said for real on either copy are kept, each with its earlier day', () => {
    const m = mergeProgress(make({ said: { a: '2026-12-14' } }), make({ said: { a: '2026-12-10', b: '2026-12-12' } }));
    expect(m.said).toEqual({ a: '2026-12-10', b: '2026-12-12' });
  });

  test('dishes cooked on either copy are kept, each with its earlier day', () => {
    const m = mergeProgress(make({ cooked: { koshari: '2026-12-14' } }), make({ cooked: { koshari: '2026-12-10', ful: '2026-12-12' } }));
    expect(m.cooked).toEqual({ koshari: '2026-12-10', ful: '2026-12-12' });
  });

  test('fazzouras opened on either copy are kept, each with its earlier day', () => {
    const m = mergeProgress(make({ fazzouras: { koshari: '2026-12-14' } }), make({ fazzouras: { koshari: '2026-12-10', bakkar: '2026-12-12' } }));
    expect(m.fazzouras).toEqual({ koshari: '2026-12-10', bakkar: '2026-12-12' });
  });

  test('review counts keep the larger figure; badges keep the earlier day', () => {
    const local = make({ reviewsByDay: { '2026-12-14': 20 }, badges: { week: '2026-12-14' } });
    const remote = make({ reviewsByDay: { '2026-12-14': 40, '2026-12-13': 5 }, badges: { week: '2026-12-12', month: '2026-12-13' } });
    const m = mergeProgress(local, remote);
    expect(m.reviewsByDay).toEqual({ '2026-12-13': 5, '2026-12-14': 40 });
    expect(m.badges).toEqual({ week: '2026-12-12', month: '2026-12-13' });
  });

  test('XP keeps the larger figure for each day', () => {
    const m = mergeProgress(make({ xpByDay: { '2026-12-14': 30, '2026-12-15': 10 } }), make({ xpByDay: { '2026-12-15': 25, '2026-12-13': 5 } }));
    expect(m.xpByDay).toEqual({ '2026-12-13': 5, '2026-12-14': 30, '2026-12-15': 25 });
  });

  test('hints seen and flags from both; this phone wins a flag clash', () => {
    const m = mergeProgress(
      make({ seen: { 'hint:listen': true }, flags: { 'p/a': { soundsOff: true } } }),
      make({ seen: { 'hint:type': true }, flags: { 'p/a': { wrong: true }, 'p/b': { note: 'x' } } }),
    );
    expect(m.seen).toEqual({ 'hint:listen': true, 'hint:type': true });
    expect(m.flags).toEqual({ 'p/a': { wrong: true, soundsOff: true }, 'p/b': { note: 'x' } });
  });

  test("this phone's settings stay", () => {
    const local = make({ settings: { ...defaultProgress().settings, name: 'Sam', helper: 'tap' } });
    const remote = make({ settings: { ...defaultProgress().settings, name: '', helper: 'off' } });
    expect(mergeProgress(local, remote).settings).toEqual(local.settings);
  });

  test('neither copy is changed', () => {
    const local = make({ lessonsDone: { u1l1: '2026-12-10' } });
    const remote = make({ lessonsDone: { u1l2: '2026-12-11' } });
    mergeProgress(local, remote);
    expect(local.lessonsDone).toEqual({ u1l1: '2026-12-10' });
    expect(remote.lessonsDone).toEqual({ u1l2: '2026-12-11' });
  });
});

describe('restore: loading a code on this phone', () => {
  test("takes the code's progress and settings, but keeps this phone's name", () => {
    const local = make({ lessonsDone: { u1l1: '2026-12-01' }, settings: { ...defaultProgress().settings, name: 'Sam' } });
    const remote = make({ lessonsDone: { u2l1: '2026-12-14' }, settings: { ...defaultProgress().settings, name: '', helper: 'off', welcomed: true } });
    const r = restore(local, remote);
    expect(r.lessonsDone).toEqual({ u2l1: '2026-12-14' });
    expect(r.settings).toEqual({ ...remote.settings, name: 'Sam' });
  });
});

test('withoutName blanks only the name', () => {
  const p = make({ lessonsDone: { u1l1: '2026-12-01' }, settings: { ...defaultProgress().settings, name: 'Sam' } });
  const out = withoutName(p);
  expect(out.settings.name).toBe('');
  expect(out.lessonsDone).toEqual(p.lessonsDone);
  expect(p.settings.name).toBe('Sam');
});

test('spelling scores: the copy with more practice wins, skill by skill', () => {
  const at = (spelling: Progress['spelling']) => ({ ...defaultProgress(), spelling });
  const merged = mergeProgress(at({ 'letter-s': { n: 9, miss: 0.1 }, 'long-w': { n: 1, miss: 0.4 } }), at({ 'letter-s': { n: 3, miss: 0.8 }, 'letter-t': { n: 2, miss: 0.5 } }));
  expect(merged.spelling).toEqual({ 'letter-s': { n: 9, miss: 0.1 }, 'long-w': { n: 1, miss: 0.4 }, 'letter-t': { n: 2, miss: 0.5 } });
});
