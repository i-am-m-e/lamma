import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defaultProgress, type Progress } from '../domain/progress';
import { createSync, SYNC_KEY } from './sync';

const URL_ = 'https://lamma-sync.example.workers.dev';
const CODE = 'olive-tram-lantern-4821';
const OTHER = 'apple-bear-cloud-0042';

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

/** A pretend store: GET and PUT on /v1/progress/<code>, or offline when `down` is set. */
function server() {
  const saved = new Map<string, string>();
  const calls: { method: string; code: string; body?: { progress: Progress; savedAt: string } }[] = [];
  const s = {
    saved,
    calls,
    down: false,
    hold: null as Promise<void> | null,
    /** Holds back only the requests for one code. */
    holds: new Map<string, Promise<void>>(),
    puts: () => calls.filter((c) => c.method === 'PUT'),
    fetch: vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const code = String(url).split('/').pop()!;
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, code, body });
      if (s.hold) await s.hold;
      if (s.holds.has(code)) await s.holds.get(code);
      if (s.down) throw new TypeError('Failed to fetch');
      if (method === 'PUT') {
        saved.set(code, String(init.body));
        return new Response(null, { status: 204 });
      }
      const got = saved.get(code);
      return got ? new Response(got, { status: 200 }) : new Response(null, { status: 404 });
    }),
  };
  return s;
}

const remoteCopy = (p: Partial<Progress>) => JSON.stringify({ progress: { ...defaultProgress(), ...p }, savedAt: '2026-12-14T10:00:00.000Z' });

function setup(local: Partial<Progress> = {}, opts: { url?: string; storage?: Storage; srv?: ReturnType<typeof server> } = {}) {
  let progress: Progress = { ...defaultProgress(), ...local };
  const storage = opts.storage ?? memoryStorage();
  const srv = opts.srv ?? server();
  const set = vi.fn((p: Progress) => {
    progress = p;
  });
  const sync = createSync({
    url: opts.url ?? URL_,
    storage,
    fetch: srv.fetch as unknown as typeof fetch,
    getProgress: () => progress,
    setProgress: set,
    now: () => new Date('2026-12-15T21:00:00.000Z'),
    newCode: () => CODE,
  });
  return { sync, srv, storage, set, progress: () => progress, change: (p: Partial<Progress>) => (progress = { ...progress, ...p }) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('saving progress online', () => {
  test('without a store address nothing is sent', async () => {
    const { sync, srv } = setup({}, { url: '' });
    await sync.start();
    expect(sync.state().status).toBe('off');
    expect(srv.fetch).not.toHaveBeenCalled();
  });

  test('the first open makes a code, keeps it, and saves the progress under it', async () => {
    const { sync, srv, storage } = setup({ lessonsDone: { u1l1: '2026-12-15' } });
    await sync.start();
    expect(sync.state()).toMatchObject({ code: CODE, status: 'saved', savedAt: '2026-12-15T21:00:00.000Z' });
    expect(JSON.parse(storage.getItem(SYNC_KEY)!).code).toBe(CODE);
    expect(srv.puts()).toHaveLength(1);
    expect(srv.puts()[0].body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
    const again = setup({}, { storage, srv });
    await again.sync.start();
    expect(again.sync.state().code).toBe(CODE);
  });

  test('opening merges the online copy in and saves the merged progress back', async () => {
    const srv = server();
    srv.saved.set(CODE, remoteCopy({ lessonsDone: { u1l2: '2026-12-14' } }));
    const storage = memoryStorage();
    storage.setItem(SYNC_KEY, JSON.stringify({ code: CODE }));
    const { sync, progress, set } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv, storage });
    await sync.start();
    expect(set).toHaveBeenCalled();
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15', u1l2: '2026-12-14' });
    expect(srv.puts().at(-1)!.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15', u1l2: '2026-12-14' });
  });

  test('a change is sent once, 3 seconds later; the same progress is not sent again', async () => {
    const { sync, srv, change } = setup();
    await sync.start();
    const before = srv.puts().length;
    change({ lessonsDone: { u1l1: '2026-12-15' } });
    sync.schedule();
    sync.schedule();
    await vi.advanceTimersByTimeAsync(2_900);
    expect(srv.puts()).toHaveLength(before);
    await vi.advanceTimersByTimeAsync(200);
    expect(srv.puts()).toHaveLength(before + 1);
    sync.schedule();
    await vi.advanceTimersByTimeAsync(3_100);
    expect(srv.puts()).toHaveLength(before + 1);
  });

  test("her name never leaves the phone", async () => {
    const { sync, srv } = setup({ settings: { ...defaultProgress().settings, name: 'Sam' } });
    await sync.start();
    expect(srv.puts()[0].body!.progress.settings.name).toBe('');
  });

  test('offline: nothing changes, and the next change tries again from the start', async () => {
    const srv = server();
    srv.down = true;
    const { sync, set, change } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv });
    await sync.start();
    expect(sync.state().status).toBe('offline');
    expect(set).not.toHaveBeenCalled();
    srv.down = false;
    change({ lessonsDone: { u1l1: '2026-12-15', u1l2: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(3_100);
    expect(srv.calls.filter((c) => c.method === 'GET').length).toBe(2);
    expect(sync.state().status).toBe('saved');
  });

  test('a change made before the online copy arrives is merged with it, never sent over it', async () => {
    const srv = server();
    srv.saved.set(CODE, remoteCopy({ lessonsDone: { u2l1: '2026-12-10' } }));
    const storage = memoryStorage();
    storage.setItem(SYNC_KEY, JSON.stringify({ code: CODE }));
    let release!: () => void;
    srv.hold = new Promise((r) => (release = r));
    const { sync, change } = setup({}, { srv, storage });
    const started = sync.start();
    change({ lessonsDone: { u1l1: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(3_100);
    expect(srv.puts()).toHaveLength(0);
    srv.hold = null;
    release();
    await started;
    await vi.advanceTimersByTimeAsync(3_100);
    for (const put of srv.puts()) expect(put.body!.progress.lessonsDone).toHaveProperty('u2l1');
    expect(srv.puts().at(-1)!.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15', u2l1: '2026-12-10' });
  });
});

describe('two phones on one code', () => {
  test("a change is merged with what the other phone saved meanwhile, never sent over it", async () => {
    const srv = server();
    const { sync, change, progress } = setup({}, { srv });
    await sync.start();
    srv.saved.set(CODE, remoteCopy({ lessonsDone: { u2l1: '2026-12-15' } })); // the other phone, a minute later
    change({ lessonsDone: { u1l1: '2026-12-15' } });
    sync.schedule();
    await vi.advanceTimersByTimeAsync(3_100);
    expect(srv.puts().at(-1)!.body!.progress.lessonsDone).toEqual({ u1l1: '2026-12-15', u2l1: '2026-12-15' });
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15', u2l1: '2026-12-15' });
  });
});

describe('using a code from another phone', () => {
  test("a code loaded while the opening catch-up is still on its way isn't mixed with this phone's code", async () => {
    const srv = server();
    srv.saved.set(CODE, remoteCopy({ lessonsDone: { u2l1: '2026-12-10' } }));
    srv.saved.set(OTHER, remoteCopy({ lessonsDone: { u3l1: '2026-12-12' } }));
    const storage = memoryStorage();
    storage.setItem(SYNC_KEY, JSON.stringify({ code: CODE }));
    let release!: () => void;
    srv.holds.set(CODE, new Promise((r) => (release = r)));
    const { sync, progress } = setup({}, { srv, storage });
    const started = sync.start();
    const loading = sync.useCode(OTHER);
    await vi.advanceTimersByTimeAsync(10);
    srv.holds.clear();
    release();
    await started;
    expect(await loading).toBe('loaded');
    await vi.advanceTimersByTimeAsync(3_100);
    expect(progress().lessonsDone).toEqual({ u3l1: '2026-12-12' });
    expect(JSON.parse(srv.saved.get(OTHER)!).progress.lessonsDone).toEqual({ u3l1: '2026-12-12' });
    expect(sync.state().code).toBe(OTHER);
  });

  test("this phone's progress is saved under its own code first, even if it was offline until now", async () => {
    const srv = server();
    srv.saved.set(OTHER, remoteCopy({ lessonsDone: { u3l1: '2026-12-12' } }));
    srv.down = true;
    const { sync } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv });
    await sync.start();
    srv.down = false;
    expect(await sync.useCode(OTHER)).toBe('loaded');
    expect(JSON.parse(srv.saved.get(CODE)!).progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
  });

  test("loads that code's progress, keeping this phone's own progress saved under its old code", async () => {
    const srv = server();
    srv.saved.set(OTHER, remoteCopy({ lessonsDone: { u2l1: '2026-12-10' }, settings: { ...defaultProgress().settings, helper: 'off' } }));
    const { sync, progress } = setup({ lessonsDone: { u1l1: '2026-12-15' }, settings: { ...defaultProgress().settings, name: 'Sam' } }, { srv });
    await sync.start();
    expect(await sync.useCode('  Apple Bear cloud 0042 ')).toBe('loaded');
    expect(progress().lessonsDone).toEqual({ u2l1: '2026-12-10' });
    expect(progress().settings).toMatchObject({ helper: 'off', name: 'Sam' });
    expect(sync.state().code).toBe(OTHER);
    expect(JSON.parse(srv.saved.get(CODE)!).progress.lessonsDone).toEqual({ u1l1: '2026-12-15' });
  });

  test('a code with nothing saved, a mistyped code, or no connection changes nothing', async () => {
    const srv = server();
    const { sync, progress, set } = setup({ lessonsDone: { u1l1: '2026-12-15' } }, { srv });
    await sync.start();
    set.mockClear();
    expect(await sync.useCode(OTHER)).toBe('not-found');
    expect(await sync.useCode('apple-bear')).toBe('invalid');
    srv.down = true;
    expect(await sync.useCode(OTHER)).toBe('offline');
    expect(set).not.toHaveBeenCalled();
    expect(progress().lessonsDone).toEqual({ u1l1: '2026-12-15' });
    expect(sync.state().code).toBe(CODE);
  });
});
