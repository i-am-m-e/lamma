/** Where she is in a lesson she hasn't finished, kept on this phone so the lesson can carry on later. */
import type { Content } from '../content/types';
import type { Q, Step } from './questions';
import type { SessionPlace } from './session';

export const PLACES_KEY = 'lamma.lessonPlaces';

/** The practice round: the session plus what the screen counts (answers given, wrong first tries). */
export interface PracticePlace extends SessionPlace {
  count: number;
  firstWrong: number;
}

export interface LessonPlace {
  v: 1;
  steps: Step[];
  questions: Q[];
  /** Steps done; equal to steps.length once the practice round has begun. */
  at: number;
  practice?: PracticePlace;
  /** New phrases she said she already knows ("I know this one"). */
  known?: string[];
}

type Places = Record<string, unknown>;

function readAll(storage: Storage | null): Places {
  try {
    const data: unknown = JSON.parse(storage?.getItem(PLACES_KEY) ?? '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Places) : {};
  } catch {
    return {};
  }
}

function writeAll(storage: Storage | null, places: Places): void {
  try {
    if (Object.keys(places).length) storage?.setItem(PLACES_KEY, JSON.stringify(places));
    else storage?.removeItem(PLACES_KEY);
  } catch {
    // Full or blocked: the lesson still works, it just can't be picked up later.
  }
}

/** Every phrase id a question shows. */
function phraseIdsIn(q: Q): string[] {
  switch (q.kind) {
    case 'match':
      return q.phraseIds;
    case 'whoTo':
      return q.options;
    case 'reply':
      return [q.promptId, ...q.options];
    case 'toArabic':
      return [q.phraseId, ...q.options];
    case 'spell':
      return []; // never part of a lesson
    default:
      return [q.phraseId];
  }
}

function questionsOk(qs: unknown, c: Content): qs is Q[] {
  return Array.isArray(qs) && qs.every((q) => q && typeof q === 'object' && phraseIdsIn(q as Q).every((id) => id in c.phrases));
}

function isPlace(p: unknown, c: Content): p is LessonPlace {
  if (!p || typeof p !== 'object') return false;
  const { v, steps, questions, at, practice, known } = p as LessonPlace;
  if (v !== 1 || !Array.isArray(steps) || !Number.isInteger(at) || at < 0 || at > steps.length) return false;
  if (known !== undefined && !(Array.isArray(known) && known.every((id) => typeof id === 'string'))) return false;
  const stepsOk = steps.every((s) =>
    s?.kind === 'teach' ? Array.isArray(s.ids) && s.ids.every((id) => id in c.phrases) : s?.kind === 'check' && questionsOk([s.q], c),
  );
  if (!stepsOk || !questionsOk(questions, c)) return false;
  if (practice === undefined) return true;
  return (
    questionsOk(practice.queue, c) &&
    Array.isArray(practice.retry) &&
    practice.retry.length === practice.queue.length &&
    typeof practice.first === 'object' &&
    [practice.run, practice.best, practice.wrong, practice.count, practice.firstWrong].every(Number.isInteger)
  );
}

/** The kept place for this lesson, or null (and it is dropped) when there is none or it no longer fits the app. */
export function loadPlace(storage: Storage | null, lessonId: string, c: Content): LessonPlace | null {
  const places = readAll(storage);
  const p = places[lessonId];
  if (p === undefined) return null;
  if (isPlace(p, c)) return p;
  delete places[lessonId];
  writeAll(storage, places);
  return null;
}

export function savePlace(storage: Storage | null, lessonId: string, place: LessonPlace): void {
  writeAll(storage, { ...readAll(storage), [lessonId]: place });
}

/** Forget one lesson's place, or every place when no lesson is named. */
export function clearPlace(storage: Storage | null, lessonId?: string): void {
  if (lessonId === undefined) return writeAll(storage, {});
  const places = readAll(storage);
  if (!(lessonId in places)) return;
  delete places[lessonId];
  writeAll(storage, places);
}
