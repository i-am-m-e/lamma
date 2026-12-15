import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Content } from '../content/types';
import type { Day } from '../domain/dates';
import type { Progress } from '../domain/progress';

export interface AppState {
  content: Content;
  progress: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  /** The day the screen opened. */
  today: Day;
  /** The day right now: use it when something finishes, which may be after midnight. */
  now: () => Day;
}

export const AppCtx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const app = useContext(AppCtx);
  if (!app) throw new Error('useApp needs an <AppCtx.Provider> above it');
  return app;
}
