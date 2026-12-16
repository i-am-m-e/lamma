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

  test('the review card further along wins, whichever side it is on', () => {
    const ahead = card(3, '2026-12-18');
    const behind = card(2, '2026-12-20');
    expect(mergeProgress(make({ cards: { x: ahead } }), make({ cards: { x: behind } })).cards.x).toEqual(ahead);
    expect(mergeProgress(make({ cards: { x: behind } }), make({ cards: { x: ahead } })).cards.x).toEqual(ahead);
    const later = card(2, '2026-12-22');
    expect(mergeProgress(make({ cards: { x: behind } }), make({ cards: { x: later } })).cards.x).toEqual(later);
    const both = mergeProgress(make({ cards: { a: ahead } }), make({ cards: { b: behind } }));
    expect(Object.keys(both.cards).sort()).toEqual(['a', 'b']);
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
