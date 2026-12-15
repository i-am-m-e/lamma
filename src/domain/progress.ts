import type { Day } from './dates';
import { INTERVALS, type Card } from './srs';

export interface Settings {
  name: string;
  helper: 'always' | 'tap' | 'off';
  speed: 'n' | 's';
  sfx: boolean;
  speaking: boolean;
}

export interface Flag {
  wrong?: boolean;
  soundsOff?: boolean;
  note?: string;
}

export interface Progress {
  version: 1;
  lessonsDone: Record<string, Day>;
  dialoguesDone: Record<string, Day>;
  cards: Record<string, Card>;
  xpByDay: Record<Day, number>;
  settings: Settings;
  /** Keyed by clip id: p/<phraseId> or d/<dialogueId>/<lineId>. */
  flags: Record<string, Flag>;
}

export const STORAGE_KEY = 'lamma.v1';

export function defaultProgress(): Progress {
  return {
    version: 1,
    lessonsDone: {},
    dialoguesDone: {},
    cards: {},
    xpByDay: {},
    settings: { name: '', helper: 'always', speed: 'n', sfx: true, speaking: true },
    flags: {},
  };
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

function card(v: unknown): Card | undefined {
  if (!isObject(v) || !isDay(v.due) || !isCount(v.box) || v.box < 1 || v.box > INTERVALS.length) return undefined;
  return { box: v.box, due: v.due, seen: isCount(v.seen) ? v.seen : 0, wrong: isCount(v.wrong) ? v.wrong : 0 };
}

function flag(v: unknown): Flag | undefined {
  if (!isObject(v)) return undefined;
  const f: Flag = {};
  if (typeof v.wrong === 'boolean') f.wrong = v.wrong;
  if (typeof v.soundsOff === 'boolean') f.soundsOff = v.soundsOff;
  if (typeof v.note === 'string') f.note = v.note;
  return f;
}

/** Keep what is well-formed in a saved object, entry by entry, and fill the rest from defaults. */
function sanitize(raw: Record<string, unknown>): Progress {
  const d = defaultProgress();
  const s = isObject(raw.settings) ? raw.settings : {};
  const day = (v: unknown) => (isDay(v) ? v : undefined);
  return {
    version: 1,
    lessonsDone: entries(raw.lessonsDone, day),
    dialoguesDone: entries(raw.dialoguesDone, day),
    cards: entries(raw.cards, card),
    xpByDay: entries(raw.xpByDay, (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)),
    flags: entries(raw.flags, flag),
    settings: {
      name: pick(s.name, (x) => typeof x === 'string', d.settings.name),
      helper: pick(s.helper, (x) => x === 'always' || x === 'tap' || x === 'off', d.settings.helper),
      speed: pick(s.speed, (x) => x === 'n' || x === 's', d.settings.speed),
      sfx: pick(s.sfx, (x) => typeof x === 'boolean', d.settings.sfx),
      speaking: pick(s.speaking, (x) => typeof x === 'boolean', d.settings.speaking),
    },
  };
}

/**
 * Move saved progress from renamed phrase ids to their new ids (review cards and sound flags).
 * When both ids have a card, the one further along (higher box, then later due day) is kept.
 */
export function migrate(p: Progress, renamed: Record<string, string>): Progress {
  if (!Object.keys(renamed).length) return p;
  const cards: Record<string, Card> = {};
  for (const [id, card] of Object.entries(p.cards)) {
    const to = renamed[id] ?? id;
    const other = cards[to];
    const ahead = !other || card.box > other.box || (card.box === other.box && card.due > other.due);
    if (ahead) cards[to] = card;
  }
  const flags: Record<string, Flag> = {};
  for (const [clip, flag] of Object.entries(p.flags)) {
    const m = /^p\/(.+)$/.exec(clip);
    const to = m && renamed[m[1]] ? `p/${renamed[m[1]]}` : clip;
    flags[to] = { ...flags[to], ...flag };
  }
  return { ...p, cards, flags };
}

/** Never throws: anything unreadable gives the defaults. */
export function loadProgress(storage: Storage): Progress {
  try {
    const raw: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    if (!isObject(raw) || raw.version !== 1) return defaultProgress();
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
  if (!isObject(raw) || raw.version !== 1) {
    return { error: "That file isn't a Lamma backup (it's missing the Lamma version mark)." };
  }
  return sanitize(raw);
}

export function addXp(p: Progress, xp: number, today: Day): Progress {
  return { ...p, xpByDay: { ...p.xpByDay, [today]: (p.xpByDay[today] ?? 0) + xp } };
}
