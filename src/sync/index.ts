import { getProgress, onProgressSaved, storage, updateProgress } from '../state';
import { SYNC_URL } from './config';
import { createSync } from './sync';

/** This phone's link to the progress store (off while SYNC_URL is empty). */
export const sync = createSync({
  url: SYNC_URL,
  storage: storage(),
  fetch: (input, init) => fetch(input, init),
  getProgress,
  setProgress: (p) => updateProgress(() => p),
});

/** On opening: catch up with the online copy, send changes as they happen, and catch up again on return. */
export function startSync(): void {
  if (!SYNC_URL) return;
  onProgressSaved(() => sync.schedule());
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync.start();
  });
  void sync.start();
}
