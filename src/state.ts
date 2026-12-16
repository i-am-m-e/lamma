import { useEffect, useReducer } from 'preact/hooks';
import { content } from './content';
import { loadProgress, migrate, saveProgress, defaultProgress, type Progress } from './domain/progress';

/** localStorage, or nothing when the browser refuses it (some private modes do). */
export function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

let current: Progress | null = null;
const listeners = new Set<() => void>();
const savedListeners = new Set<(p: Progress) => void>();

export function getProgress(): Progress {
  if (!current) {
    const s = storage();
    current = s ? migrate(loadProgress(s), content.renamed) : defaultProgress();
  }
  return current;
}

/** Apply a change, save it, and re-render every screen using progress. Never throws on a full or blocked store. */
export function updateProgress(update: (p: Progress) => Progress): void {
  current = update(getProgress());
  const s = storage();
  try {
    if (s) saveProgress(s, current);
  } catch {
    // Storage full or blocked: progress still works for this visit.
  }
  for (const l of listeners) l();
  for (const l of savedListeners) l(current);
}

/** Hear about every change to progress (saving it online listens here). Returns a way to stop. */
export function onProgressSaved(fn: (p: Progress) => void): () => void {
  savedListeners.add(fn);
  return () => void savedListeners.delete(fn);
}

export function useProgress(): [Progress, typeof updateProgress] {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const l = () => rerender(undefined);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return [getProgress(), updateProgress];
}

/** For tests: forget the cached progress so the next read comes from storage. */
export function resetProgressCache(): void {
  current = null;
}
