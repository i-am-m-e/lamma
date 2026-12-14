import type { Day } from './dates';
import type { Card } from './srs';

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

/** Keep what is well-formed in a saved object and fill the rest from defaults. */
function sanitize(raw: Record<string, unknown>): Progress {
  const d = defaultProgress();
  const s = isObject(raw.settings) ? raw.settings : {};
  return {
    version: 1,
    lessonsDone: pick(raw.lessonsDone, isObject, d.lessonsDone),
    dialoguesDone: pick(raw.dialoguesDone, isObject, d.dialoguesDone),
    cards: pick(raw.cards, isObject, d.cards),
    xpByDay: pick(raw.xpByDay, isObject, d.xpByDay),
    flags: pick(raw.flags, isObject, d.flags),
    settings: {
      name: pick(s.name, (x) => typeof x === 'string', d.settings.name),
      helper: pick(s.helper, (x) => x === 'always' || x === 'tap' || x === 'off', d.settings.helper),
      speed: pick(s.speed, (x) => x === 'n' || x === 's', d.settings.speed),
      sfx: pick(s.sfx, (x) => typeof x === 'boolean', d.settings.sfx),
      speaking: pick(s.speaking, (x) => typeof x === 'boolean', d.settings.speaking),
    },
  };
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
