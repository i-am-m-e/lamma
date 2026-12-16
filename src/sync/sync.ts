import { importProgress, type Progress } from '../domain/progress';
import { isCode, newCode as makeCode, normalizeCode } from './code';
import { mergeProgress, restore, withoutName } from './merge';

/** This phone's progress code and when its progress was last saved online. */
export const SYNC_KEY = 'lamma.sync';
const DELAY = 3_000;
const TIMEOUT = 8_000;

export type SyncStatus = 'off' | 'starting' | 'saved' | 'offline';
export interface SyncState {
  code: string;
  savedAt: string | null;
  status: SyncStatus;
}
export type UseCodeResult = 'loaded' | 'same' | 'not-found' | 'invalid' | 'offline';

export interface SyncDeps {
  /** The store's address; empty means saving online is off. */
  url: string;
  storage: Storage | null;
  fetch: typeof fetch;
  getProgress: () => Progress;
  setProgress: (p: Progress) => void;
  now?: () => Date;
  newCode?: () => string;
}

interface Remote {
  progress: Progress;
  savedAt: string | null;
}

/**
 * Keeps this phone's progress and its online copy in step. On opening: fetch the online copy, merge it
 * in, and send back the result. After a change: send it 3 seconds later. Nothing is ever sent before the
 * online copy has been merged in, so a fresh or offline phone can't overwrite progress made elsewhere.
 * Every failure is silent: progress on the phone works as before, and the next change tries again.
 */
export function createSync(deps: SyncDeps) {
  const now = deps.now ?? (() => new Date());
  let state: SyncState = { code: '', savedAt: null, status: deps.url ? 'starting' : 'off' };
  let pulled = false;
  let lastSent: string | null = null; // the online copy as we last knew it
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const set = (s: Partial<SyncState>) => {
    state = { ...state, ...s };
    for (const l of listeners) l();
  };

  function remember() {
    try {
      deps.storage?.setItem(SYNC_KEY, JSON.stringify({ code: state.code, savedAt: state.savedAt }));
    } catch {
      // Storage full or blocked: the code still works for this visit.
    }
  }

  function recall(): { code?: unknown; savedAt?: unknown } {
    try {
      return JSON.parse(deps.storage?.getItem(SYNC_KEY) ?? 'null') ?? {};
    } catch {
      return {};
    }
  }

  async function call(method: 'GET' | 'PUT', code: string, body?: string): Promise<Response | null> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const headers = body ? { 'content-type': 'application/json' } : undefined;
      return await deps.fetch(`${deps.url}/v1/progress/${code}`, { method, body, headers, signal: ctl.signal });
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  /** The online copy; 'missing' when the code has none (or an unreadable one); null when offline. */
  async function readRemote(code: string): Promise<Remote | 'missing' | null> {
    const res = await call('GET', code);
    if (!res) return null;
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    try {
      const data = await res.json();
      const progress = importProgress(JSON.stringify(data.progress));
      if ('error' in progress) return 'missing';
      return { progress, savedAt: typeof data.savedAt === 'string' ? data.savedAt : null };
    } catch {
      return 'missing';
    }
  }

  async function push(): Promise<void> {
    const copy = withoutName(deps.getProgress());
    const json = JSON.stringify(copy);
    if (json === lastSent) {
      if (state.status !== 'saved') set({ status: 'saved' });
      return;
    }
    const savedAt = now().toISOString();
    const res = await call('PUT', state.code, JSON.stringify({ progress: copy, savedAt }));
    if (res?.ok) {
      lastSent = json;
      set({ status: 'saved', savedAt });
      remember();
    } else {
      set({ status: 'offline' });
    }
  }

  async function pullAndPush(): Promise<void> {
    const remote = await readRemote(state.code);
    if (remote === null) return set({ status: 'offline' });
    if (remote !== 'missing') {
      const local = deps.getProgress();
      const merged = mergeProgress(local, remote.progress);
      if (JSON.stringify(merged) !== JSON.stringify(local)) deps.setProgress(merged);
      lastSent = JSON.stringify(withoutName(remote.progress));
      if (remote.savedAt) set({ savedAt: remote.savedAt });
    }
    pulled = true;
    await push();
  }

  /** On opening: find or make this phone's code, then catch up with the online copy. */
  function start(): Promise<void> {
    if (!deps.url) return Promise.resolve();
    if (running) return running;
    running = (async () => {
      if (!state.code) {
        const kept = recall();
        const code = typeof kept.code === 'string' && isCode(kept.code) ? kept.code : (deps.newCode ?? makeCode)();
        set({ code, savedAt: typeof kept.savedAt === 'string' ? kept.savedAt : null });
        remember();
      }
      await pullAndPush();
    })().finally(() => {
      running = null;
    });
    return running;
  }

  /** After a change: send it 3 seconds later (catching up first if the online copy never arrived). */
  function schedule(): void {
    if (!deps.url) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void (running ?? (pulled ? push() : start()));
    }, DELAY);
  }

  /**
   * Switch this phone to another code: its own progress stays saved under its old code, and the other
   * code's progress (and settings, but not this phone's name) replaces it here.
   */
  async function useCode(text: string): Promise<UseCodeResult> {
    const code = normalizeCode(text);
    if (!isCode(code)) return 'invalid';
    if (code === state.code) return 'same';
    const remote = await readRemote(code);
    if (remote === null) return 'offline';
    if (remote === 'missing') return 'not-found';
    if (pulled) await push();
    const restored = restore(deps.getProgress(), remote.progress);
    lastSent = JSON.stringify(withoutName(restored));
    pulled = true;
    set({ code, savedAt: remote.savedAt, status: 'saved' });
    remember();
    deps.setProgress(restored);
    return 'loaded';
  }

  return {
    start,
    schedule,
    useCode,
    state: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

export type Sync = ReturnType<typeof createSync>;
