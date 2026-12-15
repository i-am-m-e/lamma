import { expect, test } from 'vitest';
import {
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
  expect(defaultProgress().settings).toEqual({ name: '', helper: 'always', speed: 'n', sfx: true, speaking: true });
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
  for (const bad of ['not json', '[]', '{"foo":1}', '{"version":2}']) {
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
