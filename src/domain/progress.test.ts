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
  expect(defaultProgress().settings).toEqual({ name: '', helper: 'always', speed: 's', sfx: true, music: true, musicVolume: 0.5, typing: false, typingAsked: false, checking: false, welcomed: false, calm: false, startUnit: 1 });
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
  test('renamed phrases keep their review card and flags; a reviewed card beats one only just met', () => {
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

test('reduce motion: off for saves from before the setting, and turning it on is kept', () => {
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { sfx: false } }))).settings.calm).toBe(false);
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { calm: true } }))).settings.calm).toBe(true);
  expect(loadProgress(fakeStorage(JSON.stringify({ version: 2, settings: { calm: 'yes' } }))).settings.calm).toBe(false);
});

describe('typing questions wait until she has settled in', () => {
  const load = (p: object) => loadProgress(fakeStorage(JSON.stringify({ version: 2, ...p }))).settings;
  const three = { u1l1: '2026-12-15', u1l2: '2026-12-16', u1l3: '2026-12-17' };

  test('a save from before the offer: off and not asked yet in her first lessons', () => {
    expect(load({ lessonsDone: { u1l1: '2026-12-15' }, settings: { typing: true } })).toMatchObject({ typing: false, typingAsked: false });
    expect(load({ settings: { sfx: false } })).toMatchObject({ typing: false, typingAsked: false });
  });

  test('a save from before the offer: someone further on keeps typing, and is not asked', () => {
    expect(load({ lessonsDone: three, settings: { typing: true } })).toMatchObject({ typing: true, typingAsked: true });
  });

  test('a save from before the offer: a choice to turn typing off is kept', () => {
    expect(load({ lessonsDone: three, settings: { typing: false } })).toMatchObject({ typing: false, typingAsked: true });
    expect(load({ settings: { typing: false } })).toMatchObject({ typing: false, typingAsked: true });
  });

  test('once the offer exists, her answer is kept as saved', () => {
    expect(load({ settings: { typing: true, typingAsked: true } })).toMatchObject({ typing: true, typingAsked: true });
    expect(load({ lessonsDone: three, settings: { typing: false, typingAsked: false } })).toMatchObject({ typing: false, typingAsked: false });
    expect(load({ settings: { typing: 'no', typingAsked: true } })).toMatchObject({ typing: false, typingAsked: true });
  });
});

describe('review redesign fields', () => {
  const fsrsCard = { box: 3, due: '2026-12-27', seen: 2, wrong: 0, s: 10.96, d: 2.11, r: '2026-12-16' };

  test('FSRS memory on cards, review counts and badges survive a save and load', () => {
    const p = {
      ...defaultProgress(),
      cards: { a: fsrsCard },
      reviewsByDay: { '2026-12-16': 40 },
      badges: { week: '2026-12-16' },
      plates: { u1l1: '2026-12-16' },
    };
    const storage = fakeStorage(null);
    saveProgress(storage, p);
    expect(loadProgress(storage)).toEqual(p);
  });

  test('damaged memory fields are dropped and the card falls back to its box', () => {
    const raw = {
      ...defaultProgress(),
      cards: { a: { ...fsrsCard, s: -1, d: 40, r: 'soon' }, b: { ...fsrsCard, s: 'x' } },
      reviewsByDay: { '2026-12-16': -3, bad: 4, '2026-12-15': 12 },
      badges: { week: 'not a day', month: '2026-12-16' },
      plates: { u1l1: 'later', u1l2: '2026-12-15' },
    };
    const p = importProgress(JSON.stringify(raw));
    if ('error' in p) throw new Error(p.error);
    expect(p.cards.a).toEqual({ box: 3, due: '2026-12-27', seen: 2, wrong: 0 });
    expect(p.cards.b).toEqual({ box: 3, due: '2026-12-27', seen: 2, wrong: 0, d: 2.11, r: '2026-12-16' });
    expect(p.reviewsByDay).toEqual({ '2026-12-15': 12 });
    expect(p.badges).toEqual({ month: '2026-12-16' });
    expect(p.plates).toEqual({ u1l2: '2026-12-15' });
  });

  test('a release-1 save without the new fields loads with empty records', () => {
    const p = importProgress(JSON.stringify({ version: 2, cards: { a: { box: 2, due: '2026-12-20', seen: 1, wrong: 0 } } }));
    if ('error' in p) throw new Error(p.error);
    expect(p.cards.a).toEqual({ box: 2, due: '2026-12-20', seen: 1, wrong: 0 });
    expect(p.reviewsByDay).toEqual({});
    expect(p.badges).toEqual({});
    expect(p.plates).toEqual({});
  });

  test('a year of ten units stays well under the sync server limit (64 KB)', () => {
    const p = defaultProgress();
    for (let u = 1; u <= 10; u++) {
      for (let i = 0; i < 40; i++) p.cards[`u${u}-some-phrase-${i}`] = { ...fsrsCard, s: 123.45, d: 7.89 };
      for (let l = 1; l <= 7; l++) p.lessonsDone[`u${u}l${l}`] = '2027-01-01';
    }
    for (let day = 0; day < 365; day++) p.xpByDay[addDaysFrom('2027-01-01', day)] = 85;
    for (let i = 0; i < 20; i++) p.badges[`badge-${i}`] = '2027-01-01';
    for (let day = 0; day < 7; day++) p.reviewsByDay[addDaysFrom('2027-12-25', day)] = 100;
    const bytes = new TextEncoder().encode(JSON.stringify({ progress: p, savedAt: '2027-12-31T21:00:00.000Z' })).length;
    expect(bytes).toBeLessThan(60_000);
  });
});

function addDaysFrom(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

test('the starting unit is kept, and anything but a whole number from 1 falls back to 1', () => {
  const saved = (startUnit: unknown) => {
    const p = defaultProgress();
    return loadProgress(fakeStorage(JSON.stringify({ ...p, settings: { ...p.settings, startUnit } }))).settings.startUnit;
  };
  expect(saved(3)).toBe(3);
  for (const bad of [0, -1, 2.5, '3', undefined]) expect(saved(bad)).toBe(1);
});

test('spelling scores survive a save and load; damaged ones are dropped, and older saves start empty', () => {
  const { spelling: _, ...older } = defaultProgress();
  expect(importProgress(JSON.stringify(older))).toMatchObject({ spelling: {} });
  const p = { ...defaultProgress(), spelling: { 'letter-s': { n: 4, miss: 0.25 }, a: { n: -1, miss: 0 }, b: { n: 2, miss: 7 }, c: 'x' } };
  expect(importProgress(JSON.stringify(p))).toHaveProperty('spelling', { 'letter-s': { n: 4, miss: 0.25 } });
});

test('dishes she has cooked survive a save and load; damaged ones are dropped, and older saves start empty', () => {
  const { cooked: _, ...older } = defaultProgress();
  expect(importProgress(JSON.stringify(older))).toMatchObject({ cooked: {} });
  const p = { ...defaultProgress(), cooked: { koshari: '2026-12-20', ful: 'soon' } };
  expect(importProgress(JSON.stringify(p))).toHaveProperty('cooked', { koshari: '2026-12-20' });
});

test("what she made in Tata's kitchen survives a save and load; damaged entries are dropped, and older saves start empty", () => {
  const { kitchen: _, ...older } = defaultProgress();
  expect(importProgress(JSON.stringify(older))).toMatchObject({ kitchen: {} });
  const p = { ...defaultProgress(), kitchen: { tea: { day: '2026-12-30', n: 2 }, molokhia: { day: 'soon', n: 1 }, soup: { day: '2026-12-30', n: 0 } } };
  expect(importProgress(JSON.stringify(p))).toHaveProperty('kitchen', { tea: { day: '2026-12-30', n: 2 } });
});

test('kitchen music: older saves get it on at half volume, and an odd volume is put right', () => {
  const load = (settings: object) => loadProgress(fakeStorage(JSON.stringify({ version: 2, settings }))).settings;
  expect(load({ sfx: false })).toMatchObject({ music: true, musicVolume: 0.5 });
  expect(load({ music: false, musicVolume: 0.8 })).toMatchObject({ music: false, musicVolume: 0.8 });
  for (const odd of [0, -1, 7, 'loud', null]) expect(load({ musicVolume: odd }).musicVolume).toBe(0.5);
});

test('what she has said for real survives a save and load, and follows a renamed phrase', () => {
  const { said: _, ...older } = defaultProgress();
  expect(importProgress(JSON.stringify(older))).toMatchObject({ said: {} });
  const p = { ...defaultProgress(), said: { 'u1-old': '2026-12-30', 'u1-bad': 'soon' } };
  const loaded = importProgress(JSON.stringify(p)) as typeof p;
  expect(loaded.said).toEqual({ 'u1-old': '2026-12-30' });
  expect(migrate(loaded, { 'u1-old': 'u1-new' }).said).toEqual({ 'u1-new': '2026-12-30' });
  expect(migrate({ ...loaded, said: { 'u1-old': '2026-12-20', 'u1-new': '2026-12-30' } }, { 'u1-old': 'u1-new' }).said).toEqual({ 'u1-new': '2026-12-20' });
});
