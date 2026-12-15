import { describe, expect, test } from 'vitest';
import {
  migrate,
  addXp,
  defaultProgress,
  exportProgress,
  importProgress,
  loadProgress,
  saveProgress,
  STORAGE_KEY,
} from './progress';

function fakeStorage(raw: string | null): Storage {
  const data = new Map<string, string>();
  if (raw !== null) data.set(STORAGE_KEY, raw);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() { return data.size; },
  };
}

test('default settings', () => {
  expect(defaultProgress().settings).toEqual({ name: '', helper: 'always', speed: 's', sfx: true, typing: true, checking: false, welcomed: false });
  expect(defaultProgress().seen).toEqual({});
});

test('garbage, wrong version or nothing saved → defaults, never throws', () => {
  for (const raw of [null, '{', '"x"', 'null', '[]', '{"version":7}']) {
    const p = loadProgress(fakeStorage(raw));
    expect(p.settings.helper).toBe('always');
    expect(p.lessonsDone).toEqual({});
  }
});

test('missing or wrongly typed fields are filled from defaults, good fields kept', () => {
  const raw = JSON.stringify({ version: 1, lessonsDone: { u1l1: '2026-12-14' }, cards: [1, 2], xpByDay: 'x', settings: { name: 'Sam', helper: 'nonsense' } });
  const p = loadProgress(fakeStorage(raw));
  expect(p.lessonsDone).toEqual({ u1l1: '2026-12-14' });
  expect(p.cards).toEqual({});
  expect(p.xpByDay).toEqual({});
  expect(p.settings.name).toBe('Sam');
  expect(p.settings.helper).toBe('always');
});

test('save then load gives the same progress', () => {
  const s = fakeStorage(null);
  const p = addXp(defaultProgress(), 20, '2026-12-14');
  saveProgress(s, p);
  expect(loadProgress(s)).toEqual(p);
});

test('import rejects non-JSON and the wrong shape with a readable error', () => {
  for (const bad of ['not json', '[]', '{"foo":1}', '{"version":7}']) {
    const r = importProgress(bad);
    expect('error' in r && r.error.length > 0).toBe(true);
  }
});

test('export → import round-trips', () => {
  const p = addXp(defaultProgress(), 15, '2026-12-13');
  p.lessonsDone.u1l1 = '2026-12-13';
  expect(importProgress(exportProgress(p))).toEqual(p);
});

test('addXp adds to the day without changing the original', () => {
  const p0 = defaultProgress();
  const p1 = addXp(p0, 20, '2026-12-14');
  const p2 = addXp(p1, 10, '2026-12-14');
  expect(p2.xpByDay).toEqual({ '2026-12-14': 30 });
  expect(p0.xpByDay).toEqual({});
});

test('damaged entries inside an otherwise good backup are dropped, so no screen can crash on them', () => {
  const r = importProgress(
    JSON.stringify({
      version: 1,
      cards: {
        good: { box: 2, due: '2026-12-15', seen: 1, wrong: 0 },
        nothing: null,
        noDue: { box: 1 },
        boxTooHigh: { box: 9, due: '2026-12-15', seen: 0, wrong: 0 },
        text: 'x',
      },
      xpByDay: { '2026-12-14': 20, '2026-12-13': 'lots', '2026-12-12': -5, '2026-12-11': null },
      lessonsDone: { u1l1: '2026-12-14', u1l2: 5 },
      dialoguesDone: { 'u1-dlg': '2026-12-14', 'u2-dlg': {} },
      flags: { 'p/a': { soundsOff: true, note: 'ok' }, 'p/b': null, 'p/c': { note: 7, wrong: 'yes' } },
    }),
  );
  if ('error' in r) throw new Error(r.error);
  expect(r.cards).toEqual({ good: { box: 2, due: '2026-12-15', seen: 1, wrong: 0 } });
  expect(r.xpByDay).toEqual({ '2026-12-14': 20 });
  expect(r.lessonsDone).toEqual({ u1l1: '2026-12-14' });
  expect(r.dialoguesDone).toEqual({ 'u1-dlg': '2026-12-14' });
  expect(r.flags).toEqual({ 'p/a': { soundsOff: true, note: 'ok' }, 'p/c': {} });
});

describe('migrate', () => {
  test('renamed phrases keep their review card and flags; the card further along wins a clash', () => {
    const p = defaultProgress();
    p.cards = {
      'u1-old': { box: 3, due: '2026-12-20', seen: 4, wrong: 1 },
      'u1-new': { box: 1, due: '2026-12-15', seen: 1, wrong: 0 },
      'u1-other': { box: 2, due: '2026-12-16', seen: 2, wrong: 0 },
    };
    p.flags = { 'p/u1-old': { soundsOff: true }, 'd/u1-dlg/l01': { wrong: true } };
    const m = migrate(p, { 'u1-old': 'u1-new' });
    expect(m.cards).toEqual({
      'u1-new': { box: 3, due: '2026-12-20', seen: 4, wrong: 1 },
      'u1-other': { box: 2, due: '2026-12-16', seen: 2, wrong: 0 },
    });
    expect(m.flags).toEqual({ 'p/u1-new': { soundsOff: true }, 'd/u1-dlg/l01': { wrong: true } });
  });

  test('nothing to rename leaves progress as it was', () => {
    const p = defaultProgress();
    p.cards = { a: { box: 1, due: '2026-12-15', seen: 1, wrong: 0 } };
    expect(migrate(p, {})).toEqual(p);
  });
});

test('a 1.0 save moves to slow speed once; a later choice of natural is kept', () => {
  const old = JSON.stringify({ version: 1, settings: { speed: 'n', name: 'Sam' } });
  const p = loadProgress(fakeStorage(old));
  expect(p.settings.speed).toBe('s');
  expect(p.settings.name).toBe('Sam');
  const s = fakeStorage(null);
  saveProgress(s, { ...p, settings: { ...p.settings, speed: 'n' } });
  expect(loadProgress(s).settings.speed).toBe('n');
});

test('a 1.0 save with a lesson done skips the welcome; a fresh one does not', () => {
  const used = JSON.stringify({ version: 1, lessonsDone: { u1l1: '2026-12-14' } });
  expect(loadProgress(fakeStorage(used)).settings.welcomed).toBe(true);
  const fresh = JSON.stringify({ version: 1 });
  expect(loadProgress(fakeStorage(fresh)).settings.welcomed).toBe(false);
});

test('one-time hints she has seen are kept; anything else in that list is dropped', () => {
  const raw = JSON.stringify({ version: 2, seen: { 'hint:listen': true, 'hint:match': 'yes', x: 1 } });
  expect(loadProgress(fakeStorage(raw)).seen).toEqual({ 'hint:listen': true });
});

test("a 1.0 save's finished lessons stay finished under 1.1's shorter lessons", () => {
  const day = '2026-12-10';
  const old = JSON.stringify({ version: 1, lessonsDone: { u1l3: day, u1l5: '2026-12-11', u2l1: day, u2l4: day } });
  expect(loadProgress(fakeStorage(old)).lessonsDone).toEqual({
    u1l3: day,
    u1l4: day,
    u1l6: '2026-12-11',
    u2l1: day,
    u2l2: day,
    u2l6: day,
    u2l7: day,
  });
  const all = { u1l1: day, u1l2: day, u1l3: day, u1l4: day, u1l5: day, u2l1: day, u2l2: day, u2l3: day, u2l4: day };
  const done = loadProgress(fakeStorage(JSON.stringify({ version: 1, lessonsDone: all }))).lessonsDone;
  expect(Object.keys(done).sort()).toEqual(
    ['u1l1', 'u1l2', 'u1l3', 'u1l4', 'u1l5', 'u1l6', 'u2l1', 'u2l2', 'u2l3', 'u2l4', 'u2l5', 'u2l6', 'u2l7'],
  );
});

test('a 1.1 save keeps its lesson ids as they are', () => {
  const now = JSON.stringify({ version: 2, lessonsDone: { u1l3: '2026-12-15' } });
  expect(loadProgress(fakeStorage(now)).lessonsDone).toEqual({ u1l3: '2026-12-15' });
});

test('typing questions: on for saves from before the setting, and a choice to turn them off is kept', () => {
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { sfx: false } }))).settings.typing).toBe(true);
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { typing: false } }))).settings.typing).toBe(false);
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { typing: 'no' } }))).settings.typing).toBe(true);
});
