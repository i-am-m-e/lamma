import type { Deleted, Failure, Signed } from '../account/api';
import { importProgress, type Progress } from '../domain/progress';
import { isCode, newCode as makeCode, normalizeCode } from './code';
import { combine, mergeProgress, restore, withoutName } from './merge';

/** This phone's progress code and when its progress was last saved online. */
export const SYNC_KEY = 'lamma.sync';
/** The account this phone is signed in to: its username and sign-in token. */
export const ACCOUNT_KEY = 'lamma.account';
const DELAY = 3_000;
const TIMEOUT = 8_000;

/**
 * signed-out: the store no longer takes the sign-in token. retired: the code's progress now belongs
 * to an account. stopped: the online copy was deleted, so nothing is sent until it's turned on again.
 */
export type SyncStatus = 'off' | 'starting' | 'saved' | 'offline' | 'signed-out' | 'retired' | 'stopped';
export interface SyncState {
  /** The progress code, while not signed in. */
  code: string;
  savedAt: string | null;
  status: SyncStatus;
  /** The account, while signed in. */
  username: string | null;
}

/** What sign-up sends besides the username and password: this phone's progress and its code. */
export interface OwnProgress {
  progress: Progress;
  savedAt: string;
  code?: string;
}

const OFFLINE: Failure = { ok: false, error: 'offline' };
/** busy: the store answered, but can't do it now (a daily limit, most likely). */
export type DeleteCopyResult = 'deleted' | 'busy' | 'offline';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export type UseCodeResult = 'loaded' | 'same' | 'not-found' | 'invalid' | 'offline' | 'retired';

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

/** JSON with every object's keys in order, so the same progress always reads the same. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

interface Remote {
  progress: Progress;
  savedAt: string | null;
}

/** Where the online copy lives: under a code, or under an account with its token. */
type Target = { path: string; token?: string };

/**
 * Keeps this phone's progress and its online copy in step. On opening, and 3 seconds after a change:
 * fetch the online copy, merge it in, and send back the result if it differs. Nothing is ever sent
 * without first merging the online copy, so no phone can overwrite progress made on another.
 * One catch-up runs at a time. Every failure is silent: progress on the phone works as before, and the
 * next change tries again.
 */
export function createSync(deps: SyncDeps) {
  const now = deps.now ?? (() => new Date());
  let state: SyncState = { code: '', savedAt: null, status: deps.url ? 'starting' : 'off', username: null };
  let token: string | null = null; // with state.username, while signed in
  let lastSent: string | null = null; // the online copy as we last knew it
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let trouble: 'offline' | 'busy' = 'offline'; // why the last call that failed did
  const listeners = new Set<() => void>();

  const set = (s: Partial<SyncState>) => {
    state = { ...state, ...s };
    for (const l of listeners) l();
  };

  function remember() {
    try {
      deps.storage?.setItem(SYNC_KEY, JSON.stringify({ code: state.code, savedAt: state.savedAt, ...(state.status === 'stopped' ? { stopped: true } : {}) }));
    } catch {
      // Storage full or blocked: the code still works for this visit.
    }
  }

  function recall(): { code?: unknown; savedAt?: unknown; stopped?: unknown } {
    try {
      return JSON.parse(deps.storage?.getItem(SYNC_KEY) ?? 'null') ?? {};
    } catch {
      return {};
    }
  }

  function rememberAccount() {
    try {
      if (state.username && token) deps.storage?.setItem(ACCOUNT_KEY, JSON.stringify({ username: state.username, token }));
      else deps.storage?.removeItem(ACCOUNT_KEY);
    } catch {
      // As above.
    }
  }

  function recallAccount(): { username: string; token: string } | null {
    try {
      const kept = JSON.parse(deps.storage?.getItem(ACCOUNT_KEY) ?? 'null');
      return typeof kept?.username === 'string' && typeof kept?.token === 'string' && TOKEN.test(kept.token) ? kept : null;
    } catch {
      return null;
    }
  }

  const codeTarget = (code: string): Target => ({ path: `/v1/progress/${code}` });
  const accountTarget = (t: string): Target => ({ path: '/v1/account/progress', token: t });
  const here = (): Target => (state.username && token ? accountTarget(token) : codeTarget(state.code));

  async function call(method: 'GET' | 'PUT' | 'DELETE', target: Target, body?: string): Promise<Response | null> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const headers: Record<string, string> = {};
      if (body) headers['content-type'] = 'application/json';
      if (target.token) headers.authorization = `Bearer ${target.token}`;
      const res = await deps.fetch(`${deps.url}${target.path}`, { method, body, headers, signal: ctl.signal });
      if (res.status >= 500) trouble = 'busy';
      return res;
    } catch {
      trouble = 'offline';
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  /** Why a code is closed (410): its progress went to an account, or was deleted. */
  async function closedBecause(res: Response): Promise<'retired' | 'deleted'> {
    try {
      return (await res.json())?.error === 'deleted' ? 'deleted' : 'retired';
    } catch {
      return 'retired';
    }
  }

  /** Nothing goes online from here on; the progress stays on the phone. */
  function stop() {
    lastSent = null;
    set({ code: '', savedAt: null, status: 'stopped' });
    remember();
  }

  /**
   * The online copy; 'missing' when there is none (or an unreadable one); 'signed-out', 'retired' or
   * 'deleted' when the store refuses the token or the code; null when offline.
   */
  async function readRemote(target: Target): Promise<Remote | 'missing' | 'signed-out' | 'retired' | 'deleted' | null> {
    const res = await call('GET', target);
    if (!res) return null;
    if (res.status === 404) return 'missing';
    if (res.status === 401) return 'signed-out';
    if (res.status === 410) return closedBecause(res);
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
    const json = canonical(copy);
    if (json === lastSent) {
      if (state.status !== 'saved') set({ status: 'saved' });
      return;
    }
    const savedAt = now().toISOString();
    const res = await call('PUT', here(), JSON.stringify({ progress: copy, savedAt }));
    if (res?.ok) {
      lastSent = json;
      set({ status: 'saved', savedAt });
      remember();
    } else if (res?.status === 401) {
      set({ status: 'signed-out' });
    } else if (res?.status === 410) {
      if ((await closedBecause(res)) === 'deleted') stop();
      else set({ status: 'retired' });
    } else {
      set({ status: 'offline' });
    }
  }

  async function pullAndPush(): Promise<void> {
    const remote = await readRemote(here());
    if (remote === null) return set({ status: 'offline' });
    if (remote === 'deleted') return stop(); // on another phone: this one keeps its progress, and stops too
    // Never write past a refusal: a retired code is never recreated, and a dead token waits for sign-in.
    if (remote === 'signed-out' || remote === 'retired') return set({ status: remote });
    if (remote !== 'missing') {
      const local = deps.getProgress();
      const merged = mergeProgress(local, remote.progress);
      if (canonical(merged) !== canonical(local)) deps.setProgress(merged);
      lastSent = canonical(withoutName(remote.progress));
      if (remote.savedAt) set({ savedAt: remote.savedAt });
    }
    await push();
  }

  /** Find this phone's account or code, or make a code the first time (unless its copy was deleted). */
  function ensureCode(): void {
    if (state.code || state.username || state.status === 'stopped') return;
    const kept = recall();
    const savedAt = typeof kept.savedAt === 'string' ? kept.savedAt : null;
    const account = recallAccount();
    if (account) {
      token = account.token;
      return set({ username: account.username, code: '', savedAt });
    }
    if (kept.stopped === true) return set({ status: 'stopped', savedAt: null });
    const code = typeof kept.code === 'string' && isCode(kept.code) ? kept.code : (deps.newCode ?? makeCode)();
    set({ code, savedAt });
    remember();
  }

  /** From now on this phone saves to the account. */
  function becomeAccount(username: string, t: string, savedAt: string | null, sent: string | null) {
    token = t;
    lastSent = sent;
    set({ username, code: '', savedAt, status: 'saved' });
    remember();
    rememberAccount();
  }

  /** Runs `fn` once nothing else is talking to the store, so two catch-ups never cross. */
  async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
    while (running) await running;
    const result = fn();
    const done: Promise<void> = result.then(
      () => undefined,
      () => undefined,
    );
    running = done;
    void done.then(() => {
      if (running === done) running = null;
    });
    return result;
  }

  /** On opening (and on coming back to the app): catch up with the online copy. */
  function start(): Promise<void> {
    if (!deps.url) return Promise.resolve();
    if (running) return running;
    return exclusive(async () => {
      ensureCode();
      if (state.status !== 'stopped') await pullAndPush();
    });
  }

  /** After a change: catch up 3 seconds later, once any catch-up already on its way has finished. */
  function schedule(): void {
    if (!deps.url) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void (running ? running.then(start) : start());
    }, DELAY);
  }

  /**
   * Switch this phone to another code: its own progress stays saved under its old code, and the other
   * code's progress (and settings, but not this phone's name) replaces it here.
   */
  async function useCode(text: string): Promise<UseCodeResult> {
    const code = normalizeCode(text);
    if (!isCode(code)) return 'invalid';
    if (!deps.url) return 'offline';
    return exclusive(async () => {
      ensureCode();
      if (state.username) return 'invalid';
      if (code === state.code) return 'same';
      const remote = await readRemote(codeTarget(code));
      if (remote === null) return 'offline';
      if (remote === 'missing' || remote === 'signed-out' || remote === 'deleted') return 'not-found';
      if (remote === 'retired') return 'retired';
      // Save this phone's own progress under its own code first, as the confirm step promises.
      await pullAndPush();
      if (state.status !== 'saved') return 'offline';
      const restored = restore(deps.getProgress(), remote.progress);
      lastSent = canonical(withoutName(restored));
      set({ code, savedAt: remote.savedAt, status: 'saved' });
      remember();
      deps.setProgress(restored);
      return 'loaded';
    });
  }

  /**
   * Make an account with this phone's progress: catch up with its code first, then `send` the
   * progress and the code (which the store retires). From then on the phone saves to the account.
   */
  async function signUp(send: (own: OwnProgress) => Promise<Signed | Failure>): Promise<Signed | Failure> {
    if (!deps.url) return OFFLINE;
    return exclusive(async () => {
      ensureCode();
      if (!state.username && state.status !== 'stopped') {
        await pullAndPush();
        if (state.status === 'offline') return { ok: false, error: trouble };
      }
      const progress = withoutName(deps.getProgress());
      const savedAt = now().toISOString();
      const r = await send({ progress, savedAt, ...(state.code ? { code: state.code } : {}) });
      if (r.ok) becomeAccount(r.username, r.token, savedAt, canonical(progress));
      return r;
    });
  }

  /**
   * Sign in (or reset a password) with `send`, then load the account's progress. On a phone with a
   * code, its own progress is saved under that code first and the account's replaces it here, as with
   * "Use a code". If the code was retired, its copy was deleted, or the phone was already this account,
   * nothing is lost: the two are merged.
   */
  async function signIn(send: () => Promise<Signed | Failure>): Promise<Signed | Failure> {
    if (!deps.url) return OFFLINE;
    return exclusive(async () => {
      ensureCode();
      const before = state.username;
      if (!before && state.status !== 'stopped') {
        await pullAndPush();
        if (state.status === 'offline') return { ok: false, error: trouble };
      }
      const ownSaved = !before && state.status === 'saved';
      const r = await send();
      if (!r.ok) return r;
      const remote = await readRemote(accountTarget(r.token));
      if (remote === null) return { ok: false, error: trouble };
      if (remote === 'signed-out' || remote === 'retired' || remote === 'deleted') return OFFLINE;
      const local = deps.getProgress();
      let next = local;
      if (remote !== 'missing') {
        const switching = ownSaved || (before !== null && before !== r.username);
        if (switching) next = restore(local, remote.progress);
        else next = before ? mergeProgress(local, remote.progress) : combine(local, remote.progress);
      }
      becomeAccount(r.username, r.token, remote === 'missing' ? null : remote.savedAt, remote === 'missing' ? null : canonical(withoutName(remote.progress)));
      if (canonical(next) !== canonical(local)) deps.setProgress(next);
      await push();
      return r;
    });
  }

  /** From now on this phone saves under a new code. */
  async function startOver(): Promise<void> {
    lastSent = null;
    set({ username: null, code: (deps.newCode ?? makeCode)(), savedAt: null, status: deps.url ? 'starting' : 'off' });
    remember();
    if (deps.url) await pullAndPush();
  }

  /** Sign out: the progress stays, saved under a new code. Returns the old token. */
  async function signOut(): Promise<string | null> {
    return exclusive(async () => {
      ensureCode();
      const old = token;
      token = null;
      set({ username: null });
      rememberAccount();
      await startOver();
      return old;
    });
  }

  /** Delete the account with `send`. Once it is gone the progress is only on this phone: nothing goes online again. */
  async function deleteAccount(send: (username: string, token: string) => Promise<Deleted | Failure>): Promise<Deleted | Failure> {
    if (!deps.url) return OFFLINE;
    return exclusive(async () => {
      ensureCode();
      if (!state.username || !token) return { ok: false, error: 'signed-out' } as const;
      const r = await send(state.username, token);
      if (r.ok) {
        token = null;
        set({ username: null });
        rememberAccount();
        stop();
      }
      return r;
    });
  }

  /** Delete the online copy under this phone's code. The progress stays here, and nothing goes online again. */
  async function deleteCopy(): Promise<DeleteCopyResult> {
    if (!deps.url) return 'offline';
    return exclusive(async () => {
      ensureCode();
      if (!state.code) return 'busy';
      const res = await call('DELETE', here());
      if (!res?.ok) return res ? 'busy' : 'offline';
      stop();
      return 'deleted';
    });
  }

  /** Save online again, under a new code. */
  async function resume(): Promise<void> {
    if (!deps.url) return;
    return exclusive(async () => {
      if (state.status === 'stopped') await startOver();
    });
  }

  return {
    start,
    schedule,
    useCode,
    signUp,
    signIn,
    signOut,
    deleteAccount,
    deleteCopy,
    resume,
    state: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

export type Sync = ReturnType<typeof createSync>;
