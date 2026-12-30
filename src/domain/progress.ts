import type { SpellScore, SpellScores } from '../practice/spelling';
import type { Day } from './dates';
import { INTERVALS, newerCard, type Card } from './srs';

export interface Settings {
  name: string;
  helper: 'always' | 'tap' | 'off';
  speed: 'n' | 's';
  sfx: boolean;
  /** The tune in Tata's Kitchen, and how loud: above 0, up to 1. */
  music: boolean;
  musicVolume: number;
  /** Typing questions on the Arabic keyboard; off until she turns them on. */
  typing: boolean;
  /** She has answered Home's offer to try typing (or chosen in Settings). */
  typingAsked: boolean;
  /** Shows the tools for checking clips: "Sounds off" and the content check. */
  checking: boolean;
  /** She has seen the welcome screen. */
  welcomed: boolean;
  /** Reduce motion: the glass, dishes and cards stay still (as the phone's own setting does). */
  calm: boolean;
  /** Where she chose to start: next lessons run from this unit on, then come back to earlier ones. */
  startUnit: number;
}

export interface Flag {
  wrong?: boolean;
  soundsOff?: boolean;
  note?: string;
}

/** A dish made in the game: the first day, and how many times. */
export interface KitchenMade {
  day: Day;
  n: number;
}

export interface Progress {
  /** 1 was release 1.0; 2 adds `seen`, `checking`, `welcomed`, and slow as the default speed. */
  version: 2;
  lessonsDone: Record<string, Day>;
  dialoguesDone: Record<string, Day>;
  cards: Record<string, Card>;
  xpByDay: Record<Day, number>;
  settings: Settings;
  /** Keyed by clip id: p/<phraseId> or d/<dialogueId>/<lineId>. */
  flags: Record<string, Flag>;
  /** One-time hints she has already been shown, e.g. 'hint:listen'. */
  seen: Record<string, true>;
  /** Phrases answered in Review per day; only the last few days are kept. */
  reviewsByDay: Record<Day, number>;
  /** Badges she has earned, with the day. */
  badges: Record<string, Day>;
  /** Breakfast plates she has earned (lessons once all Strong), with the day. A lapse never takes one back. */
  plates: Record<string, Day>;
  /** Spelling practice: how each pair of letters and each long vowel is going. */
  spelling: SpellScores;
  /** Fazzouras she has opened, with the day. */
  fazzouras: Record<string, Day>;
  /** Cookbook dishes she has cooked, with the first day. */
  cooked: Record<string, Day>;
  /** What she has made in Tata's kitchen, the game. */
  kitchen: Record<string, KitchenMade>;
  /** Phrases she has used with someone in real life, by phrase id, with the first day. */
  said: Record<string, Day>;
  /** When she last reset her progress (ISO time). What came before it is never merged back in. */
  resetAt?: string;
}

/** Lessons done before Home offers typing: her first ones never need an Arabic keyboard. */
export const TYPING_AFTER = 3;

export const STORAGE_KEY = 'lamma.v1';
const KNOWN_VERSIONS: unknown[] = [1, 2];

export function defaultProgress(): Progress {
  return {
    version: 2,
    lessonsDone: {},
    dialoguesDone: {},
    cards: {},
    xpByDay: {},
    settings: { name: '', helper: 'always', speed: 's', sfx: true, music: true, musicVolume: 0.5, typing: false, typingAsked: false, checking: false, welcomed: false, calm: false, startUnit: 1 },
    flags: {},
    seen: {},
    reviewsByDay: {},
    badges: {},
    plates: {},
    spelling: {},
    fazzouras: {},
    cooked: {},
    kitchen: {},
    said: {},
  };
}

/** Everything learned is erased; the settings stay. */
export function resetProgress(p: Progress, nowIso: string): Progress {
  return { ...defaultProgress(), settings: p.settings, resetAt: nowIso };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function pick<T>(v: unknown, ok: (x: unknown) => boolean, fallback: T): T {
  return ok(v) ? (v as T) : fallback;
}

const isDay = (v: unknown): v is Day => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Keep the entries of a saved record that pass `keep` (which may also tidy them); drop the rest. */
function entries<T>(v: unknown, keep: (x: unknown) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObject(v)) return out;
  for (const [k, x] of Object.entries(v)) {
    const kept = keep(x);
    if (kept !== undefined) out[k] = kept;
  }
  return out;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function card(v: unknown): Card | undefined {
  if (!isObject(v) || !isDay(v.due) || !isCount(v.box) || v.box < 1 || v.box > INTERVALS.length) return undefined;
  const c: Card = { box: v.box, due: v.due, seen: isCount(v.seen) ? v.seen : 0, wrong: isCount(v.wrong) ? v.wrong : 0 };
  // FSRS memory, kept field by field; a card missing any of them falls back to its box (srs.memoryOf).
  if (isNumber(v.s) && v.s > 0) c.s = v.s;
  if (isNumber(v.d) && v.d >= 1 && v.d <= 10) c.d = v.d;
  if (isDay(v.r)) c.r = v.r;
  return c;
}

function spellScore(v: unknown): SpellScore | undefined {
  if (!isObject(v) || !isCount(v.n) || !isNumber(v.miss) || v.miss < 0 || v.miss > 1) return undefined;
  return { n: v.n, miss: v.miss };
}

function made(v: unknown): KitchenMade | undefined {
  if (!isObject(v) || !isDay(v.day) || !isCount(v.n) || v.n < 1) return undefined;
  return { day: v.day, n: v.n };
}

function flag(v: unknown): Flag | undefined {
  if (!isObject(v)) return undefined;
  const f: Flag = {};
  if (typeof v.wrong === 'boolean') f.wrong = v.wrong;
  if (typeof v.soundsOff === 'boolean') f.soundsOff = v.soundsOff;
  if (typeof v.note === 'string') f.note = v.note;
  return f;
}

/**
 * 1.1 split 1.0's long lessons in two, and lesson ids count lessons in order, so a 1.0 tick moves
 * to every 1.1 lesson made from that 1.0 lesson. 1.0's lessons won't change again, so this is fixed.
 */
const LESSONS_FROM_1_0: Record<string, string[]> = {
  u1l1: ['u1l1'],
  u1l2: ['u1l2'],
  u1l3: ['u1l3', 'u1l4'],
  u1l4: ['u1l5'],
  u1l5: ['u1l6'],
  u2l1: ['u2l1', 'u2l2'],
  u2l2: ['u2l3'],
  u2l3: ['u2l4', 'u2l5'],
  u2l4: ['u2l6', 'u2l7'],
};

function splitLessons(done: Record<string, Day>): Record<string, Day> {
  const out: Record<string, Day> = {};
  for (const [id, on] of Object.entries(done)) for (const to of LESSONS_FROM_1_0[id] ?? [id]) out[to] = on;
  return out;
}

/**
 * Typing used to be on from the first lesson. A save from then keeps it for someone past her first
 * lessons, and keeps a choice to turn it off; anyone earlier is asked once she has settled in.
 */
function typingChoice(s: Record<string, unknown>, lessons: number): Pick<Settings, 'typing' | 'typingAsked'> {
  if (typeof s.typingAsked === 'boolean') return { typing: s.typing === true, typingAsked: s.typingAsked };
  if (s.typing === false) return { typing: false, typingAsked: true };
  const settled = lessons >= TYPING_AFTER;
  return { typing: settled, typingAsked: settled };
}

/** Keep what is well-formed in a saved object, entry by entry, and fill the rest from defaults. */
function sanitize(raw: Record<string, unknown>): Progress {
  const d = defaultProgress();
  const s = isObject(raw.settings) ? raw.settings : {};
  const day = (v: unknown) => (isDay(v) ? v : undefined);
  const kept = entries(raw.lessonsDone, day);
  const lessonsDone = raw.version === 1 ? splitLessons(kept) : kept;
  const bool = (x: unknown) => typeof x === 'boolean';
  return {
    version: 2,
    lessonsDone,
    dialoguesDone: entries(raw.dialoguesDone, day),
    cards: entries(raw.cards, card),
    xpByDay: entries(raw.xpByDay, (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)),
    flags: entries(raw.flags, flag),
    settings: {
      name: pick(s.name, (x) => typeof x === 'string', d.settings.name),
      helper: pick(s.helper, (x) => x === 'always' || x === 'tap' || x === 'off', d.settings.helper),
      // 1.0's slow clips weren't slow, so a 1.0 save starts on the new slow speed once.
      speed: raw.version === 1 ? 's' : pick(s.speed, (x) => x === 'n' || x === 's', d.settings.speed),
      sfx: pick(s.sfx, bool, d.settings.sfx),
      music: pick(s.music, bool, d.settings.music),
      musicVolume: pick(s.musicVolume, (x) => typeof x === 'number' && x > 0 && x <= 1, d.settings.musicVolume),
      ...typingChoice(s, Object.keys(lessonsDone).length),
      checking: pick(s.checking, bool, d.settings.checking),
      welcomed: pick(s.welcomed, bool, Object.keys(lessonsDone).length > 0),
      calm: pick(s.calm, bool, d.settings.calm),
      startUnit: pick(s.startUnit, (x) => isCount(x) && x > 0, d.settings.startUnit),
    },
    seen: entries(raw.seen, (v) => (v === true ? (true as const) : undefined)),
    reviewsByDay: Object.fromEntries(
      Object.entries(entries(raw.reviewsByDay, (v) => (isCount(v) ? v : undefined))).filter(([k]) => isDay(k)),
    ),
    badges: entries(raw.badges, day),
    plates: entries(raw.plates, day),
    spelling: entries(raw.spelling, spellScore),
    fazzouras: entries(raw.fazzouras, day),
    cooked: entries(raw.cooked, day),
    kitchen: entries(raw.kitchen, made),
    said: entries(raw.said, day),
    ...(typeof raw.resetAt === 'string' && !Number.isNaN(Date.parse(raw.resetAt)) ? { resetAt: raw.resetAt } : {}),
  };
}

/**
 * Move saved progress from renamed phrase ids to their new ids (review cards, sound flags and what she has said for real).
 * When both ids have a card, the one further along (higher box, then later due day) is kept.
 */
export function migrate(p: Progress, renamed: Record<string, string>): Progress {
  if (!Object.keys(renamed).length) return p;
  const cards: Record<string, Card> = {};
  for (const [id, card] of Object.entries(p.cards)) {
    const to = renamed[id] ?? id;
    cards[to] = cards[to] ? newerCard(cards[to], card) : card;
  }
  const flags: Record<string, Flag> = {};
  for (const [clip, flag] of Object.entries(p.flags)) {
    const m = /^p\/(.+)$/.exec(clip);
    const to = m && renamed[m[1]] ? `p/${renamed[m[1]]}` : clip;
    flags[to] = { ...flags[to], ...flag };
  }
  const said: Record<string, Day> = {};
  for (const [id, on] of Object.entries(p.said)) {
    const to = renamed[id] ?? id;
    said[to] = said[to] && said[to] < on ? said[to] : on;
  }
  return { ...p, cards, flags, said };
}

/** Never throws: anything unreadable gives the defaults. */
export function loadProgress(storage: Storage): Progress {
  try {
    const raw: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    if (!isObject(raw) || !KNOWN_VERSIONS.includes(raw.version)) return defaultProgress();
    return sanitize(raw);
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(storage: Storage, p: Progress): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(p));
}

export function exportProgress(p: Progress): string {
  return JSON.stringify(p, null, 2);
}

export function importProgress(json: string): Progress | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: "That file isn't a Lamma backup (it isn't readable)." };
  }
  if (!isObject(raw) || !KNOWN_VERSIONS.includes(raw.version)) {
    return { error: "That file isn't a Lamma backup (it's missing the Lamma version mark)." };
  }
  return sanitize(raw);
}

export function addXp(p: Progress, xp: number, today: Day): Progress {
  return { ...p, xpByDay: { ...p.xpByDay, [today]: (p.xpByDay[today] ?? 0) + xp } };
}
