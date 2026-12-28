import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Failure, Signed } from '../account/api';
import { defaultProgress, resetProgress, type Progress } from '../domain/progress';
import { ACCOUNT_KEY, createSync, SYNC_KEY } from './sync';

const URL_ = 'https://lamma-sync.example.workers.dev';
const CODE = 'olive-tram-lantern-4821';
const NEW_CODE = 'moss-lizard-milk-0602';
const TOKEN = 't'.repeat(43);
const DEAD = 'd'.repeat(43);
const SAVED_AT = '2026-12-14T10:00:00.000Z';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

/** A pretend store: progress codes, retired codes, and account progress behind a token. */
function server() {
  const saved = new Map<string, string>();
  const tokens = new Map<string, string>();
  const retired = new Set<string>();
  const deleted = new Set<string>();
  const calls: { method: string; path: string; auth: string | null; body?: { progress: Progress; savedAt: string } }[] = [];
  const s = {
    saved,
    tokens,
    retired,
    deleted,
    calls,
    down: false,
    /** Refuses every save, as Cloudflare does once the day's limit is reached. */
    full: false,
    puts: () => calls.filter((c) => c.method === 'PUT'),
    fetch: vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const path = new URL(String(url)).pathname;
      const auth = new Headers(init.headers).get('authorization');
      calls.push({ method, path, auth, body: init.body ? JSON.parse(String(init.body)) : undefined });
      if (s.down) throw new TypeError('Failed to fetch');
      let key: string;
      if (path === '/v1/account/progress') {
        const user = auth ? tokens.get(auth.replace('Bearer ', '')) : undefined;
        if (!user) return new Response(JSON.stringify({ error: 'signed-out' }), { status: 401 });
        key = `acct:${user}`;
      } else {
        key = path.split('/').pop()!;
        if (retired.has(key)) return new Response(JSON.stringify({ error: 'retired' }), { status: 410 });
        if (method === 'DELETE') {
          if (s.full) return new Response(JSON.stringify({ error: 'busy' }), { status: 503 });
          if (saved.delete(key)) deleted.add(key);
          return new Response(null, { status: 204 });
        }
        if (deleted.has(key)) return new Response(JSON.stringify({ error: 'deleted' }), { status: 410 });
      }
      if (method === 'PUT' && s.full) return new Response(JSON.stringify({ error: 'busy' }), { status: 503 });
      if (method === 'PUT') {
        saved.set(key, String(init.body));
        return new Response(null, { status: 204 });
      }
      const got = saved.get(key);
      return got ? new Response(got, { status: 200 }) : new Response(null, { status: 404 });
    }),
  };
  return s;
}

const copy = (p: Partial<Progress>) => JSON.stringify({ progress: { ...defaultProgress(), ...p }, savedAt: SAVED_AT });
const signedIn = (storage: Storage, token = TOKEN) => storage.setItem(ACCOUNT_KEY, JSON.stringify({ username: 'dina_k', token }));
const onCode = (storage: Storage, code = CODE) => storage.setItem(SYNC_KEY, JSON.stringify({ code }));
const ok: Signed = { ok: true, username: 'dina_k', token: TOKEN };

function setup(local: Partial<Progress> = {}, opts: { storage?: Storage; srv?: ReturnType<typeof server>; newCode?: string } = {}) {
  let progress: Progress = { ...defaultProgress(), ...local };
  const storage = opts.storage ?? memoryStorage();
  const srv = opts.srv ?? server();
  const set = vi.fn((p: Progress) => {
    progress = p;
  });
  const sync = createSync({
    url: URL_,
    storage,
    fetch: srv.fetch as unknown as typeof fetch,
    getProgress: () => progress,
    setProgress: set,
    now: () => new Date('2026-12-15T21:00:00.000Z'),
    newCode: () => opts.newCode ?? CODE,
  });
  return { sync, srv, storage, set, progress: () => progress, change: (p: Partial<Progress>) => (progress = { ...progress, ...p }) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a signed-in phone', () => {
  test('saves to the account, with its token', async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    srv.saved.set('acct:dina_k', copy({ lessonsDone: { u1l2: '2026-12-14' } }));
    const storage = memoryStorage();
    signedIn(storage);
    const { sync, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage });
    await sync.start();
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'saved' });
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15', u1l2: '2026-12-14' });
    expect(srv.calls.every((c) => c.path === '/v1/account/progress' && c.auth === `Bearer ${TOKEN}`)).toBe(true);
    expect(srv.puts().at(-1)!.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15', u1l2: '2026-12-14' });
  });

  test('a token the store no longer takes: signed out, progress untouched, nothing sent', async () => {
    const storage = memoryStorage();
    signedIn(storage, DEAD);
    const { sync, srv, set } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { storage });
    await sync.start();
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'signed-out' });
    expect(set).not.toHaveBeenCalled();
    expect(srv.puts()).toHaveLength(0);
  });

  test('signing out keeps the progress and saves it under a new code', async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    const storage = memoryStorage();
    signedIn(storage);
    const { sync, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage, newCode: NEW_CODE });
    await sync.start();
    expect(await sync.signOut()).toBe(TOKEN);
    expect(sync.state()).toMatchObject({ username: null, code: NEW_CODE, status: 'saved' });
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15' });
    expect(storage.getItem(ACCOUNT_KEY)).toBeNull();
    expect(JSON.parse(storage.getItem(SYNC_KEY)!).code).toBe(NEW_CODE);
    const last = srv.puts().at(-1)!;
    expect(last.path).toBe(`/v1/progress/${NEW_CODE}`);
    expect(last.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
  });

  test('deleting the account keeps the progress on this phone, and nothing goes online again', async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    const storage = memoryStorage();
    signedIn(storage);
    const { sync, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage, newCode: NEW_CODE });
    await sync.start();
    const send = vi.fn(async (_username: string, _token: string) => ({ ok: true }) as const);
    expect(await sync.deleteAccount(send)).toEqual({ ok: true });
    expect(send).toHaveBeenCalledWith('dina_k', TOKEN);
    expect(sync.state()).toMatchObject({ username: null, code: '', status: 'stopped' });
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15' });
    expect(storage.getItem(ACCOUNT_KEY)).toBeNull();
    expect(srv.calls.filter((c) => c.path !== '/v1/account/progress')).toEqual([]);
  });

  test('a deletion that fails changes nothing, and needs an account', async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    const storage = memoryStorage();
    signedIn(storage);
    const { sync } = setup({}, { srv, storage });
    await sync.start();
    expect(await sync.deleteAccount(async () => ({ ok: false, error: 'wrong' }))).toEqual({ ok: false, error: 'wrong' });
    expect(sync.state().username).toBe('dina_k');
    expect(storage.getItem(ACCOUNT_KEY)).not.toBeNull();
    const other = setup({}).sync;
    const send = vi.fn(async () => ({ ok: true }) as const);
    expect(await other.deleteAccount(send)).toEqual({ ok: false, error: 'signed-out' });
    expect(send).not.toHaveBeenCalled();
  });

  test('signing in again after being signed out keeps what was done meanwhile', async () => {
    const srv = server();
    srv.saved.set('acct:dina_k', copy({ lessonsDone: { u1l2: '2026-12-14' } }));
    const storage = memoryStorage();
    signedIn(storage, DEAD);
    const { sync, progress } = setup({ lessonsDone: { u1l3: '2026-12-15' } }, { srv, storage });
    await sync.start();
    srv.tokens.set(TOKEN, 'dina_k');
    expect(await sync.signIn(async () => ok)).toEqual(ok);
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'saved' });
    expect(progress().lessonsDone).toEqual({ u1l2: '2026-12-14', u1l3: '2026-12-15' });
    expect(JSON.parse(storage.getItem(ACCOUNT_KEY)!)).toEqual({ username: 'dina_k', token: TOKEN });
  });
});

describe('a retired code', () => {
  test('stops saving with its own status, and is never written again', async () => {
    const srv = server();
    srv.retired.add(CODE);
    const storage = memoryStorage();
    onCode(storage);
    const { sync, change } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage });
    await sync.start();
    expect(sync.state()).toMatchObject({ code: CODE, status: 'retired' });
    change({ lessonsDone: { u1l1: '2026-12-15', u1l2: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(srv.puts()).toHaveLength(0);
    expect(sync.state().code).toBe(CODE);
  });
});

describe('making an account', () => {
  test("catches up first, sends this phone's progress and code, then saves to the account", async () => {
    const srv = server();
    const storage = memoryStorage();
    onCode(storage);
    const { sync, change } = setup({ lessonsDone: { u1l1: '2026-12-15' }, settings: { ...defaultProgress().settings, name: 'Sam' } }, { srv, storage });
    const send = vi.fn(async (own: { progress: Progress; savedAt: string; code?: string }) => {
      expect(srv.puts().map((c) => c.path)).toEqual([`/v1/progress/${CODE}`]);
      srv.tokens.set(TOKEN, 'dina_k');
      srv.saved.set('acct:dina_k', JSON.stringify({ progress: own.progress, savedAt: own.savedAt }));
      srv.retired.add(CODE);
      return ok;
    });
    expect(await sync.signUp(send)).toEqual(ok);
    const own = send.mock.calls[0][0];
    expect(own.code).toBe(CODE);
    expect(own.progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
    expect(own.progress.settings.name).toBe('');
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'saved' });
    expect(JSON.parse(storage.getItem(ACCOUNT_KEY)!)).toEqual({ username: 'dina_k', token: TOKEN });

    change({ lessonsDone: { u1l1: '2026-12-15', u1l2: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(5_000);
    const last = srv.puts().at(-1)!;
    expect(last.path).toBe('/v1/account/progress');
    expect(last.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15', u1l2: '2026-12-15' });
    expect(srv.calls.filter((c) => c.path === `/v1/progress/${CODE}`)).toHaveLength(2);
  });

  test('a name already taken changes nothing', async () => {
    const storage = memoryStorage();
    onCode(storage);
    const { sync } = setup({}, { storage });
    const taken: Failure = { ok: false, error: 'taken' };
    expect(await sync.signUp(async () => taken)).toEqual(taken);
    expect(sync.state()).toMatchObject({ username: null, code: CODE });
    expect(storage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  test('offline: nothing is sent', async () => {
    const { sync, srv } = setup();
    srv.down = true;
    const send = vi.fn(async () => ok);
    expect(await sync.signUp(send)).toEqual({ ok: false, error: 'offline' });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('signing in', () => {
  test("saves this phone's progress under its code first, then loads the account's", async () => {
    const srv = server();
    srv.saved.set('acct:dina_k', copy({ lessonsDone: { u2l1: '2026-12-10' } }));
    const storage = memoryStorage();
    onCode(storage);
    const local = { lessonsDone: { u1l1: '2026-12-15' }, settings: { ...defaultProgress().settings, name: 'Sam' } };
    const { sync, progress } = setup(local, { srv, storage });
    const send = vi.fn(async () => {
      expect(JSON.parse(srv.saved.get(CODE)!).progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
      srv.tokens.set(TOKEN, 'dina_k');
      return ok;
    });
    expect(await sync.signIn(send)).toEqual(ok);
    expect(progress().lessonsDone).toEqual({ u2l1: '2026-12-10' });
    expect(progress().settings.name).toBe('Sam');
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'saved' });
  });

  test('on a retired code, nothing is lost: the two are merged', async () => {
    const srv = server();
    srv.retired.add(CODE);
    srv.saved.set('acct:dina_k', copy({ lessonsDone: { u2l1: '2026-12-10' } }));
    const storage = memoryStorage();
    onCode(storage);
    const { sync, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage });
    await sync.start();
    expect(sync.state().status).toBe('retired');
    srv.tokens.set(TOKEN, 'dina_k');
    expect(await sync.signIn(async () => ok)).toEqual(ok);
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15', u2l1: '2026-12-10' });
    expect(srv.puts().at(-1)!.path).toBe('/v1/account/progress');
  });

  test('a wrong password, or no connection, changes nothing', async () => {
    const storage = memoryStorage();
    onCode(storage);
    const { sync, srv, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { storage });
    const wrong: Failure = { ok: false, error: 'wrong' };
    expect(await sync.signIn(async () => wrong)).toEqual(wrong);
    expect(sync.state()).toMatchObject({ username: null, code: CODE });
    srv.down = true;
    const send = vi.fn(async () => ok);
    expect(await sync.signIn(send)).toEqual({ ok: false, error: 'offline' });
    expect(send).not.toHaveBeenCalled();
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15' });
  });
});

describe('deleting the online copy of a progress code', () => {
  const done = { lessonsDone: { u1l1: '2026-12-15' } };
  async function deleted() {
    const t = setup(done, { newCode: NEW_CODE });
    onCode(t.storage);
    await t.sync.start();
    expect(t.srv.saved.has(CODE)).toBe(true);
    expect(await t.sync.deleteCopy()).toBe('deleted');
    return t;
  }

  test('the copy goes, the progress stays, and nothing is sent again, even after opening the app anew', async () => {
    const { sync, srv, storage, progress, change } = await deleted();
    expect(srv.calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/v1/progress/${CODE}` });
    expect(srv.saved.size).toBe(0);
    expect(progress().lessonsDone).toEqual(done.lessonsDone);
    expect(sync.state()).toEqual({ code: '', savedAt: null, status: 'stopped', username: null });

    const before = srv.calls.length;
    change({ lessonsDone: { u1l1: '2026-12-15', u1l2: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(5000);
    await sync.start();
    const again = setup(done, { srv, storage });
    await again.sync.start();
    expect(again.sync.state()).toMatchObject({ code: '', status: 'stopped' });
    expect(srv.calls).toHaveLength(before);
  });

  test('saving can be turned back on, under a new code', async () => {
    const { sync, srv, storage } = await deleted();
    await sync.resume();
    expect(sync.state()).toMatchObject({ code: NEW_CODE, status: 'saved' });
    expect(JSON.parse(srv.saved.get(NEW_CODE)!).progress.lessonsDone).toEqual(done.lessonsDone);
    const again = setup(done, { srv, storage });
    await again.sync.start();
    expect(again.sync.state()).toMatchObject({ code: NEW_CODE, status: 'saved' });
  });

  test('if it could not be deleted, it says why and nothing changes', async () => {
    const t = setup(done);
    onCode(t.storage);
    await t.sync.start();
    t.srv.full = true;
    expect(await t.sync.deleteCopy()).toBe('busy');
    t.srv.full = false;
    t.srv.down = true;
    expect(await t.sync.deleteCopy()).toBe('offline');
    expect(t.sync.state()).toMatchObject({ code: CODE, status: 'saved' });
    expect(t.srv.saved.has(CODE)).toBe(true);
  });

  test('another phone on that code keeps its progress and stops too', async () => {
    const { srv } = await deleted();
    const other = setup({ lessonsDone: { u1l3: '2026-12-15' } }, { srv });
    onCode(other.storage);
    await other.sync.start();
    expect(other.sync.state()).toMatchObject({ code: '', status: 'stopped' });
    expect(other.progress().lessonsDone).toEqual({ u1l3: '2026-12-15' });
    expect(srv.saved.size).toBe(0);
  });

  test("a deleted code can't be loaded on another phone", async () => {
    const { srv } = await deleted();
    const other = setup({}, { srv, newCode: NEW_CODE });
    expect(await other.sync.useCode(CODE)).toBe('not-found');
    expect(other.sync.state().code).toBe(NEW_CODE);
  });

  test('an account can still be made, and saving starts again there', async () => {
    const { sync, srv } = await deleted();
    srv.tokens.set(TOKEN, 'dina_k');
    const send = vi.fn(async () => ok);
    expect(await sync.signUp(send)).toEqual(ok);
    expect(send).toHaveBeenCalledWith({ progress: expect.objectContaining(done), savedAt: expect.any(String) }); // no code to take over
    expect(sync.state()).toMatchObject({ username: 'dina_k', status: 'saved' });
  });

  test('signing in to an account merges what is only on this phone, so nothing is lost', async () => {
    const { sync, srv, progress } = await deleted();
    srv.tokens.set(TOKEN, 'dina_k');
    srv.saved.set('acct:dina_k', copy({ lessonsDone: { u2l1: '2026-12-14' } }));
    expect(await sync.signIn(async () => ok)).toEqual(ok);
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15', u2l1: '2026-12-14' });
    expect(srv.saved.has(CODE)).toBe(false);
  });
});

test("when the day's saves are used up, making an account says so instead of blaming the internet", async () => {
  const t = setup({ lessonsDone: { u1l1: '2026-12-15' } });
  t.srv.full = true;
  const send = vi.fn(async () => ok);
  expect(await t.sync.signUp(send)).toEqual({ ok: false, error: 'busy' });
  expect(send).not.toHaveBeenCalled();
  expect(t.sync.state().status).toBe('offline');
});

describe('resetting progress', () => {
  const learned = { lessonsDone: { u1l1: '2026-12-15' }, xpByDay: { '2026-12-15': 40 } };

  test('stays reset: the online copy does not come back, here or from another phone', async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    const phone = () => {
      const storage = memoryStorage();
      signedIn(storage);
      return setup(learned, { srv, storage });
    };
    const here = phone();
    const other = phone();
    await here.sync.start();
    await other.sync.start();

    here.change(resetProgress({ ...defaultProgress(), ...learned }, '2026-12-15T21:00:00.000Z'));
    here.sync.schedule();
    await vi.advanceTimersByTimeAsync(5000);
    expect(here.progress().lessonsDone).toEqual({});
    expect(JSON.parse(srv.saved.get('acct:dina_k')!).progress.lessonsDone).toEqual({});

    // The other phone still holds the old progress: it follows the reset instead of bringing it back.
    await other.sync.start();
    expect(other.progress().lessonsDone).toEqual({});
    other.change({ lessonsDone: { u1l2: '2026-12-16' } });
    await other.sync.start();
    await here.sync.start();
    expect(here.progress().lessonsDone).toEqual({ u1l2: '2026-12-16' });
    expect(here.progress().xpByDay).toEqual({});
  });

  test("signing in after a reset never empties the account", async () => {
    const srv = server();
    srv.tokens.set(TOKEN, 'dina_k');
    srv.saved.set('acct:dina_k', copy(learned));
    const { sync, storage, change, progress } = setup({}, { srv });
    storage.setItem(SYNC_KEY, JSON.stringify({ code: '', stopped: true })); // so sign-in merges instead of replacing
    change(resetProgress(defaultProgress(), '2026-12-15T21:00:00.000Z'));
    await sync.start();
    expect(await sync.signIn(async () => ok)).toEqual(ok);
    expect(progress().lessonsDone).toEqual(learned.lessonsDone);
    expect(JSON.parse(srv.saved.get('acct:dina_k')!).progress.lessonsDone).toEqual(learned.lessonsDone);
  });
});
